// Passo a passo do Círcula (01/12/2026): guias bem explicados, com figuras, para quem não tem
// costume com aplicativos. Texto fixo, escrito uma vez (nada é gerado na hora — regra do Círcula).
//
// A cada 2 dias, à meia-noite (Brasília), o Feed recebe o "Passo a passo do Círcula" com o resumo
// de UM guia desta lista, na ordem, e volta ao começo quando acaba (função post_passo_a_passo, no
// banco, migration 20261231290000). O botão do post abre o guia aqui (cta_nav = "passo:<slug>").
// Ao mudar a ORDEM ou o slug de um guia, atualize também a lista da função no banco.

/** Figura de cada passo: um celular desenhado mostrando onde tocar. */
export type FiguraTipo =
  | 'menu' // menu de baixo, com o botão em destaque
  | 'tocar' // um card ou botão em destaque, com o dedo
  | 'digitar' // um campo para escrever
  | 'lista' // uma lista com um item marcado
  | 'grafico' // gráfico / resultado
  | 'pronto' // tudo certo
  | 'sino' // o sino do alto da tela

export interface Passo {
  texto: string
  figura: FiguraTipo
  /** O que aparece escrito na figura (nome do botão, campo ou item). */
  rotulo?: string
}

export interface Guia {
  slug: string
  /** Tela que o botão "Abrir agora" abre (NavKey do Dashboard). */
  nav: string
  titulo: string
  emoji: string
  /** Para que serve, em poucas palavras. */
  resumo: string
  passos: Passo[]
  dica?: string
  /** Texto do post no Feed (curto). */
  post: string
  /** Botão do post no Feed. */
  botao: string
}

export const GUIAS: Guia[] = [
  {
    slug: 'navegar',
    nav: 'inicio',
    titulo: 'Como andar pelo aplicativo',
    emoji: '🧭',
    resumo: 'O básico para nunca se perder: a página inicial, o menu de baixo e o botão Voltar.',
    passos: [
      { texto: 'Embaixo da tela fica o menu, sempre à vista. Toque em Início para voltar à página inicial de qualquer lugar.', figura: 'menu', rotulo: 'Início' },
      { texto: 'Na página inicial, passe o dedo de baixo para cima para descer e ver todos os cards. Cada card abre uma parte do app.', figura: 'tocar', rotulo: 'Card' },
      { texto: 'Algumas faixas de cards andam para o lado: encoste o dedo no card e arraste para a esquerda ou para a direita.', figura: 'lista', rotulo: 'Arraste' },
      { texto: 'Dentro de uma página, use o botão Voltar para retornar à página anterior.', figura: 'tocar', rotulo: 'Voltar' },
      { texto: 'Para atualizar a página, puxe a tela para baixo com o dedo, lá no alto, e solte.', figura: 'pronto', rotulo: 'Puxe para baixo' },
    ],
    dica: 'Se tocar em algo sem querer, não se preocupe: o Voltar sempre leva você de volta.',
    post: '🧭 Passo a passo: como andar pelo Círcula sem se perder. Veja o menu de baixo, o botão Voltar e como atualizar a página puxando a tela para baixo.',
    botao: 'Ver o passo a passo',
  },
  {
    slug: 'feed',
    nav: 'feed',
    titulo: 'Como publicar no Feed',
    emoji: '📸',
    resumo: 'O Feed é o mural da comunidade: lá você lê, comenta e compartilha o seu dia.',
    passos: [
      { texto: 'No menu de baixo, toque no ícone do meio (o quadradinho em destaque). Ele abre o Feed.', figura: 'menu', rotulo: 'Feed' },
      { texto: 'No alto do Feed, toque no espaço para escrever e conte o que quiser.', figura: 'digitar', rotulo: 'Escreva aqui…' },
      { texto: 'Quer mostrar uma foto? Toque no botão da foto e escolha uma imagem do seu celular.', figura: 'tocar', rotulo: 'Foto' },
      { texto: 'Toque em Publicar. Pronto: a sua mensagem aparece para as outras participantes.', figura: 'tocar', rotulo: 'Publicar' },
      { texto: 'Nas mensagens das outras, toque nas reações ou em Comentar para responder com carinho.', figura: 'pronto', rotulo: 'Comentar' },
    ],
    dica: 'Só quem participa da comunidade vê o Feed.',
    post: '📸 Passo a passo: como publicar uma mensagem ou uma foto no Feed e comentar nas publicações das outras meninas.',
    botao: 'Ver o passo a passo',
  },
  {
    slug: 'perfil',
    nav: 'perfil',
    titulo: 'Como arrumar o seu perfil',
    emoji: '🪪',
    resumo: 'Foto, capa e um pouco sobre você, para as outras participantes conhecerem você.',
    passos: [
      { texto: 'No menu de baixo, toque em Perfil.', figura: 'menu', rotulo: 'Perfil' },
      { texto: 'Toque na sua foto (ou no círculo vazio) para escolher uma foto do celular. Ajuste o enquadramento e confirme.', figura: 'tocar', rotulo: 'Trocar foto' },
      { texto: 'Toque em Trocar banner para escolher a imagem grande do alto do perfil.', figura: 'tocar', rotulo: 'Trocar banner' },
      { texto: 'Toque em Editar perfil e escreva a sua cidade, o seu aniversário e um pouco sobre você. Depois toque em Salvar.', figura: 'digitar', rotulo: 'Sobre você' },
      { texto: 'No seu perfil você também vê quantas pessoas visitaram você e as fotos de quem passou por lá nas últimas 24 horas.', figura: 'pronto', rotulo: 'Visitas' },
    ],
    post: '🪪 Passo a passo: como colocar a sua foto, a capa e um pouco sobre você no seu perfil. E agora dá para ver quem visitou o seu perfil nas últimas 24 horas!',
    botao: 'Ver o passo a passo',
  },
  {
    slug: 'sino',
    nav: 'inicio',
    titulo: 'Como ver os seus avisos (o sino)',
    emoji: '🔔',
    resumo: 'O sino no alto da página inicial guarda os avisos do app para você.',
    passos: [
      { texto: 'No alto da página inicial fica o sino. Quando ele balança e mostra um número, tem aviso novo.', figura: 'sino' },
      { texto: 'Toque no sino para abrir a lista de avisos.', figura: 'sino', rotulo: '2' },
      { texto: 'Toque em um aviso para ir direto ao assunto (um comentário, um evento, um recado).', figura: 'lista', rotulo: 'Aviso' },
      { texto: 'Para fechar a lista, toque no sino de novo.', figura: 'pronto' },
    ],
    post: '🔔 Passo a passo: o que é o sino no alto da página inicial e como ver os seus avisos.',
    botao: 'Ver o passo a passo',
  },
  {
    slug: 'agua',
    nav: 'agua',
    titulo: 'Como marcar a água do dia',
    emoji: '💧',
    resumo: 'Defina a sua meta e marque cada copo. A garrafa vai enchendo.',
    passos: [
      { texto: 'Na página inicial, toque no ícone da Água.', figura: 'tocar', rotulo: 'Água' },
      { texto: 'Na primeira vez, escreva o seu peso. O app calcula uma meta de água para o seu dia.', figura: 'digitar', rotulo: 'Seu peso (kg)' },
      { texto: 'Bebeu? Toque na quantidade: 200, 300 ou 500 ml (ou escreva outro valor).', figura: 'tocar', rotulo: '+ 300 ml' },
      { texto: 'A garrafa enche aos poucos. Quando chegar na meta, parabéns!', figura: 'grafico', rotulo: 'Meta do dia' },
    ],
    dica: 'Só você vê os seus registros de água.',
    post: '💧 Passo a passo: como usar a Água para acompanhar quanto você bebe no dia.',
    botao: 'Ver o passo a passo',
  },
  {
    slug: 'agenda',
    nav: 'agenda',
    titulo: 'Como anotar na Agenda',
    emoji: '📅',
    resumo: 'Compromissos, lembretes e feriados num lugar só.',
    passos: [
      { texto: 'Na página inicial, toque no calendário da semana. Ele abre a Agenda completa.', figura: 'tocar', rotulo: 'Agenda' },
      { texto: 'Escolha entre ver a Semana ou o Mês. Toque no dia que quiser.', figura: 'lista', rotulo: 'Dia 12' },
      { texto: 'Toque para adicionar um compromisso e escreva o que é e o horário.', figura: 'digitar', rotulo: 'Consulta às 15h' },
      { texto: 'Salve. O dia fica marcado e você vê tudo o que tem para fazer.', figura: 'pronto', rotulo: 'Salvar' },
    ],
    post: '📅 Passo a passo: como anotar compromissos na Agenda do Círcula e ver os feriados do mês.',
    botao: 'Ver o passo a passo',
  },
  {
    slug: 'imc',
    nav: 'imc',
    titulo: 'Como calcular o IMC e registrar o peso',
    emoji: '⚖️',
    resumo: 'Uma conta simples entre peso e altura, explicada com calma.',
    passos: [
      { texto: 'Na página inicial, toque no ícone do IMC.', figura: 'tocar', rotulo: 'IMC' },
      { texto: 'Escreva a sua altura em centímetros (por exemplo, 162) e o seu peso em quilos.', figura: 'digitar', rotulo: 'Altura: 162' },
      { texto: 'Toque em Calcular. O app mostra o resultado e explica o que ele quer dizer.', figura: 'grafico', rotulo: 'Calcular' },
      { texto: 'Em Minha evolução, registre o peso quando quiser: o gráfico mostra o seu caminho.', figura: 'grafico', rotulo: 'Registrar' },
    ],
    dica: 'O IMC não é diagnóstico. Use como ponto de partida para conversar com a nutricionista.',
    post: '⚖️ Passo a passo: como calcular o IMC e registrar o seu peso na Minha evolução.',
    botao: 'Ver o passo a passo',
  },
  {
    slug: 'circulos',
    nav: 'circulos',
    titulo: 'Como participar dos Círculos',
    emoji: '💬',
    resumo: 'Círculos são grupos por tema: viagens, maternidade, séries e muito mais.',
    passos: [
      { texto: 'Na página inicial, desça até a faixa Círculos. Arraste para o lado para ver todos.', figura: 'lista', rotulo: 'Círculos' },
      { texto: 'Toque no Círculo que combina com você. Abre a página dele.', figura: 'tocar', rotulo: 'Viagens' },
      { texto: 'Toque em Seguir para participar.', figura: 'tocar', rotulo: 'Seguir' },
      { texto: 'Escreva no Círculo como no Feed e converse com quem gosta do mesmo tema.', figura: 'digitar', rotulo: 'Oi, meninas!' },
      { texto: 'Não achou o seu tema? Toque no card Novo Círculo e sugira um grupo.', figura: 'pronto', rotulo: 'Novo Círculo' },
    ],
    post: '💬 Passo a passo: como entrar num Círculo, seguir e conversar com quem gosta do mesmo tema que você.',
    botao: 'Ver o passo a passo',
  },
  {
    slug: 'receitas',
    nav: 'receitas',
    titulo: 'Como abrir uma receita e montar a lista',
    emoji: '🍽️',
    resumo: 'As receitas da nutricionista, com ingredientes, modo de preparo e lista de compras.',
    passos: [
      { texto: 'Abra Receitas e toque numa categoria.', figura: 'tocar', rotulo: 'Receitas' },
      { texto: 'Toque na receita que quiser. Aparecem a foto, os ingredientes e o modo de preparo.', figura: 'lista', rotulo: 'Ingredientes' },
      { texto: 'Algumas receitas têm Ler em formato revista: vire as páginas com o dedo.', figura: 'tocar', rotulo: 'Formato revista' },
      { texto: 'Toque em Adicionar ingredientes à minha lista e diga para quantas pessoas. O app calcula as compras.', figura: 'tocar', rotulo: 'Para 4 pessoas' },
    ],
    post: '🍽️ Passo a passo: como abrir uma receita e mandar os ingredientes direto para a sua lista de compras.',
    botao: 'Ver o passo a passo',
  },
  {
    slug: 'lista',
    nav: 'lista',
    titulo: 'Como usar a Lista de Compras no mercado',
    emoji: '🛒',
    resumo: 'Sua lista no celular, com modo supermercado e total das compras.',
    passos: [
      { texto: 'Abra a Lista de Compras na página inicial.', figura: 'tocar', rotulo: 'Lista' },
      { texto: 'Escreva o que precisa comprar e toque em adicionar. Os itens das receitas também vêm para cá.', figura: 'digitar', rotulo: 'Arroz' },
      { texto: 'No mercado, ligue o modo supermercado e marque cada item que colocou no carrinho.', figura: 'lista', rotulo: 'Arroz ✓' },
      { texto: 'Se quiser, escreva o preço: o app soma o total da compra.', figura: 'grafico', rotulo: 'Total' },
    ],
    post: '🛒 Passo a passo: como usar a Lista de Compras e o modo supermercado na hora de fazer as compras.',
    botao: 'Ver o passo a passo',
  },
  {
    slug: 'cardapio',
    nav: 'cardapio',
    titulo: 'Como montar um cardápio no Meu Chef',
    emoji: '👩‍🍳',
    resumo: 'Vai receber visitas? O Meu Chef monta o cardápio do encontro.',
    passos: [
      { texto: 'Abra o Meu Chef na página inicial.', figura: 'tocar', rotulo: 'Meu Chef' },
      { texto: 'Escolha a ocasião (almoço, jantar, aniversário…) e para quantas pessoas.', figura: 'lista', rotulo: 'Jantar' },
      { texto: 'Veja as receitas sugeridas para o seu encontro.', figura: 'lista', rotulo: 'Entrada' },
      { texto: 'Toque para levar tudo para a Lista de Compras.', figura: 'pronto', rotulo: 'Para a lista' },
    ],
    post: '👩‍🍳 Passo a passo: como o Meu Chef monta o cardápio do seu encontro e leva tudo para a lista de compras.',
    botao: 'Ver o passo a passo',
  },
  {
    slug: 'exercicios',
    nav: 'exercicios',
    titulo: 'Como fazer um treino em casa',
    emoji: '🏋️‍♀️',
    resumo: 'Escolha quanto tempo tem e o app monta o treino, mostrando cada movimento.',
    passos: [
      { texto: 'Abra Se exercite em casa na página inicial.', figura: 'tocar', rotulo: 'Se exercite' },
      { texto: 'Escolha quanto tempo você tem (por exemplo, 10 minutos).', figura: 'lista', rotulo: '10 minutos' },
      { texto: 'Escolha o que quer trabalhar: pernas, braços, alongamento…', figura: 'lista', rotulo: 'Alongamento' },
      { texto: 'Toque em começar e siga a mulher em 3D, que mostra cada movimento.', figura: 'tocar', rotulo: 'Começar' },
    ],
    dica: 'Respeite o seu corpo. Se sentir dor, pare.',
    post: '🏋️‍♀️ Passo a passo: como montar um treino curtinho para fazer em casa no Se exercite.',
    botao: 'Ver o passo a passo',
  },
  {
    slug: 'diario',
    nav: 'diario',
    titulo: 'Como escrever no Diário da Gratidão',
    emoji: '🙏',
    resumo: 'Uma oração por dia e espaço para as suas gratidões. Só você vê.',
    passos: [
      { texto: 'Abra o Diário na página inicial.', figura: 'tocar', rotulo: 'Diário' },
      { texto: 'Leia a oração do dia com calma.', figura: 'lista', rotulo: 'Oração do dia' },
      { texto: 'Escreva até 5 coisas pelas quais você agradece hoje.', figura: 'digitar', rotulo: 'Sou grata por…' },
      { texto: 'Salve. Amanhã tem página nova esperando por você.', figura: 'pronto', rotulo: 'Salvar' },
    ],
    post: '🙏 Passo a passo: como escrever as suas gratidões no Diário. Só você vê o que escreve.',
    botao: 'Ver o passo a passo',
  },
  {
    slug: 'jardim',
    nav: 'jardim',
    titulo: 'Como cuidar do Meu Jardim',
    emoji: '🌻',
    resumo: 'Cada dia tem um desafio. Cumpriu? A sua flor ganha mais uma pétala.',
    passos: [
      { texto: 'Na página inicial, toque no card Meu Jardim.', figura: 'tocar', rotulo: 'Meu Jardim' },
      { texto: 'Leia o desafio de hoje.', figura: 'lista', rotulo: 'Desafio de hoje' },
      { texto: 'Fez o desafio? Toque no check para marcar.', figura: 'tocar', rotulo: '✓ Fiz' },
      { texto: 'A flor do mês acende mais uma pétala. Volte amanhã para o próximo!', figura: 'pronto', rotulo: '🌸' },
    ],
    post: '🌻 Passo a passo: como fazer o desafio do dia e ver a sua flor crescer no Meu Jardim.',
    botao: 'Ver o passo a passo',
  },
  {
    slug: 'financas',
    nav: 'financas',
    titulo: 'Como anotar as suas Finanças',
    emoji: '💰',
    resumo: 'Receitas, gastos e investimentos do mês, com gráficos. Só você vê.',
    passos: [
      { texto: 'No menu de baixo, toque em Finanças.', figura: 'menu', rotulo: 'Finanças' },
      { texto: 'Quer dar um nome para a sua tela? Toque no lápis ao lado do título e escreva (por exemplo, "Contas da casa").', figura: 'digitar', rotulo: 'Contas da casa' },
      { texto: 'Toque para lançar um gasto ou um ganho, escolha a categoria, o valor e o dia.', figura: 'digitar', rotulo: 'R$ 120,00' },
      { texto: 'Compra parcelada? Marque parcelada e diga em quantas vezes: o app lança cada parcela no mês certo.', figura: 'lista', rotulo: '3 vezes' },
      { texto: 'No Resumo, veja quanto entrou, quanto saiu e os gráficos do mês.', figura: 'grafico', rotulo: 'Resumo' },
    ],
    post: '💰 Passo a passo: como anotar gastos e ganhos na Finanças, lançar compras parceladas e dar um nome para a sua tela.',
    botao: 'Ver o passo a passo',
  },
  {
    slug: 'cidade',
    nav: 'cidade',
    titulo: 'Como usar a Minha cidade',
    emoji: '📍',
    resumo: 'Lugares, profissionais e eventos indicados por outras mulheres da sua cidade.',
    passos: [
      { texto: 'Abra Na minha cidade na página inicial.', figura: 'tocar', rotulo: 'Minha cidade' },
      { texto: 'Na primeira vez, escolha o seu estado e a sua cidade.', figura: 'lista', rotulo: 'Sua cidade' },
      { texto: 'Toque numa categoria (restaurantes, saúde, beleza…) e veja os lugares com estrelas e comentários.', figura: 'lista', rotulo: 'Restaurantes' },
      { texto: 'Conhece um lugar ótimo? Toque em Indicar um lugar e conte para as outras.', figura: 'tocar', rotulo: 'Indicar' },
    ],
    post: '📍 Passo a passo: como encontrar e indicar lugares e profissionais na Minha cidade.',
    botao: 'Ver o passo a passo',
  },
  {
    slug: 'eventos',
    nav: 'eventos',
    titulo: 'Como ver e confirmar presença nos Eventos',
    emoji: '🎉',
    resumo: 'Encontros presenciais e online da comunidade.',
    passos: [
      { texto: 'Abra Eventos na página inicial.', figura: 'tocar', rotulo: 'Eventos' },
      { texto: 'Veja a lista dos próximos encontros, com data e lugar.', figura: 'lista', rotulo: 'Café da manhã' },
      { texto: 'Toque no evento para ver os detalhes.', figura: 'tocar', rotulo: 'Detalhes' },
      { texto: 'Vai? Confirme a sua presença.', figura: 'pronto', rotulo: 'Vou!' },
    ],
    post: '🎉 Passo a passo: como ver os próximos Eventos da comunidade e confirmar a sua presença.',
    botao: 'Ver o passo a passo',
  },
  {
    slug: 'loja',
    nav: 'loja',
    titulo: 'Como ler os e-books da Loja',
    emoji: '🛍️',
    resumo: 'E-books e materiais da nutricionista, para ler aqui no app.',
    passos: [
      { texto: 'Abra a Loja na página inicial.', figura: 'tocar', rotulo: 'Loja' },
      { texto: 'Toque numa categoria e depois no produto para ver a capa e a descrição.', figura: 'lista', rotulo: 'E-book' },
      { texto: 'Toque em Comprar (ou em Ler, se o seu plano já inclui a Loja).', figura: 'tocar', rotulo: 'Ler' },
      { texto: 'Vire as páginas com o dedo. Use + e − para aumentar a letra.', figura: 'pronto', rotulo: '+  −' },
    ],
    post: '🛍️ Passo a passo: como encontrar e ler os e-books da Loja aqui mesmo no app.',
    botao: 'Ver o passo a passo',
  },
  {
    slug: 'help-nutri',
    nav: 'mensagens',
    titulo: 'Como falar com a nutricionista',
    emoji: '🩺',
    resumo: 'O Help Nutri é a conversa direta com a nutricionista.',
    passos: [
      { texto: 'Na página inicial, toque no card Help Nutri.', figura: 'tocar', rotulo: 'Help Nutri' },
      { texto: 'Toque no botão para chamar a nutricionista. Abre a conversa com ela.', figura: 'tocar', rotulo: 'Falar com a nutri' },
      { texto: 'Escreva a sua dúvida e envie.', figura: 'digitar', rotulo: 'Minha dúvida…' },
      { texto: 'Quando ela responder, o sino avisa você.', figura: 'sino', rotulo: '1' },
    ],
    dica: 'O Help Nutri faz parte do pacote Help Nutri ou do Premium.',
    post: '🩺 Passo a passo: como mandar a sua dúvida para a nutricionista pelo Help Nutri.',
    botao: 'Ver o passo a passo',
  },
  {
    slug: 'convite',
    nav: 'convite',
    titulo: 'Como convidar uma amiga',
    emoji: '💌',
    resumo: 'Chame uma amiga pelo WhatsApp, com a mensagem pronta.',
    passos: [
      { texto: 'Na página inicial, toque no card Convite.', figura: 'tocar', rotulo: 'Convite' },
      { texto: 'Toque no botão do WhatsApp.', figura: 'tocar', rotulo: 'WhatsApp' },
      { texto: 'Escolha a amiga na sua lista de contatos.', figura: 'lista', rotulo: 'Ana' },
      { texto: 'Envie a mensagem. Ela recebe o link para entrar no Círcula.', figura: 'pronto', rotulo: 'Enviar' },
    ],
    post: '💌 Passo a passo: como convidar uma amiga para o Círcula pelo WhatsApp.',
    botao: 'Ver o passo a passo',
  },
  {
    slug: 'respiracao',
    nav: 'respiracao',
    titulo: 'Como fazer um exercício de respiração',
    emoji: '🌬️',
    resumo: 'Práticas curtas para acalmar o corpo e a mente.',
    passos: [
      { texto: 'Abra Respiração na página inicial.', figura: 'tocar', rotulo: 'Respiração' },
      { texto: 'Escolha uma prática e veja quanto tempo ela dura.', figura: 'lista', rotulo: '3 minutos' },
      { texto: 'Sente-se confortável e siga as orientações na tela.', figura: 'tocar', rotulo: 'Começar' },
      { texto: 'Inspire… expire… Pronto, um minuto só seu.', figura: 'pronto' },
    ],
    post: '🌬️ Passo a passo: como fazer um exercício de respiração em poucos minutos.',
    botao: 'Ver o passo a passo',
  },
  {
    slug: 'tempo',
    nav: 'tempo',
    titulo: 'Como ver a previsão do tempo',
    emoji: '🌤️',
    resumo: 'A previsão da sua cidade, hora a hora e da semana.',
    passos: [
      { texto: 'No alto da página inicial, toque no tempo (o solzinho ou a nuvem com a temperatura).', figura: 'tocar', rotulo: '24°' },
      { texto: 'Se o celular perguntar, permita usar a localização: assim a previsão é da sua cidade.', figura: 'tocar', rotulo: 'Permitir' },
      { texto: 'Veja o tempo hora a hora e os próximos dias.', figura: 'grafico', rotulo: 'Hora a hora' },
    ],
    post: '🌤️ Passo a passo: como ver a previsão do tempo da sua cidade, hora a hora.',
    botao: 'Ver o passo a passo',
  },
  {
    slug: 'planos',
    nav: 'planos',
    titulo: 'Como ver e assinar os planos',
    emoji: '✨',
    resumo: 'O que cada plano libera e como assinar com segurança.',
    passos: [
      { texto: 'Na página inicial, toque no card Assine o Círcula.', figura: 'tocar', rotulo: 'Assine' },
      { texto: 'Veja os planos e o que cada um libera. O Premium inclui tudo.', figura: 'lista', rotulo: 'Premium' },
      { texto: 'Toque no plano que quiser e escolha mensal, semestral ou anual.', figura: 'tocar', rotulo: 'Anual' },
      { texto: 'Escolha Pix, boleto ou cartão e siga as instruções da tela.', figura: 'pronto', rotulo: 'Pix' },
    ],
    post: '✨ Passo a passo: como ver o que cada plano do Círcula libera e como assinar.',
    botao: 'Ver o passo a passo',
  },
  {
    slug: 'ajuda',
    nav: 'ajuda',
    titulo: 'Como achar respostas na Ajuda',
    emoji: '❓',
    resumo: 'A Central de Ajuda responde as dúvidas sobre o app.',
    passos: [
      { texto: 'No menu de baixo, toque em Ajuda.', figura: 'menu', rotulo: 'Ajuda' },
      { texto: 'Escreva uma palavra no campo de busca (por exemplo, "senha").', figura: 'digitar', rotulo: 'senha' },
      { texto: 'Toque na pergunta para abrir a resposta.', figura: 'lista', rotulo: 'Como alterar…' },
      { texto: 'Ainda com dúvida? Fale com a nutricionista pelo Help Nutri.', figura: 'pronto', rotulo: 'Help Nutri' },
    ],
    post: '❓ Passo a passo: como encontrar a resposta para as suas dúvidas na Central de Ajuda.',
    botao: 'Ver o passo a passo',
  },
]

export function guiaPorSlug(slug: string | null | undefined): Guia | null {
  if (!slug) return null
  return GUIAS.find((g) => g.slug === slug) ?? null
}

/** "passo:agua" -> "agua"; "passo" -> "" (lista). null se não for um link de passo a passo. */
export function slugDoLink(link: string): string | null {
  if (link === 'passo' || link === 'passo-a-passo') return ''
  if (link.startsWith('passo:')) return link.slice(6)
  return null
}
