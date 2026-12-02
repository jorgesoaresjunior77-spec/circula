import { useMemo } from 'react'
import { m, inViewOnce, riseVariants } from '../lib/motionKit'
import type { Profile } from '../types/profile'
import type { CommunityWithMembers, JoinResult } from '../types/community'
import type { NavKey } from './PrimaryNav'
import { useCircles } from '../hooks/useCircles'
import { useContent } from '../hooks/useContent'
import { useCommunityAccessBlocked } from '../hooks/useCommunityAccessBlocked'
import { useCommunityCardImages } from '../hooks/useCommunityCardImages'
import { useSignedImageUrl } from '../hooks/useSignedImageUrl'
import { useProducts } from '../hooks/useProducts'
import { useMagazines } from '../hooks/useMagazines'
import { CreateCommunityForm } from './CreateCommunityForm'
import { CommunityView } from './CommunityView'
import { CommunityAccessBlockedCard } from './CommunityAccessBlockedCard'
import { HomeCommunityHeader } from './HomeCommunityHeader'
import { HomeExperienceStrip } from './HomeExperienceStrip'
import { HomeCirclesSection } from './HomeCirclesSection'
import { HomeCityCard } from './HomeCityCard'
import { useCityBadge, useMyCity } from '../hooks/useCity'
import { HomeMagazineStrip } from './HomeMagazineStrip'
import { MagazineManager } from './MagazineManager'
import { HomeMenuBanner } from './HomeMenuBanner'
import { HomeGratitudeCard } from './HomeGratitudeCard'
import { HomePlansCard } from './HomePlansCard'
import { HomeEditorialCards } from './HomeEditorialCards'
import { HomeWeekCalendar } from './HomeWeekCalendar'
import { AnalogClock } from './AnalogClock'
import { HomeGreeting } from './HomeGreeting'
import { HomeToolCards } from './HomeToolCards'
import { HomePartnersStrip } from './HomePartnersStrip'
import { requestCityListing } from '../lib/city'
import { HomeFooter } from './HomeFooter'
import { HomeQuotesTicker } from './HomeQuotesTicker'
import { HomeGroupTitle } from './HomeGroupTitle'
import { HomeFeatureBanner } from './HomeFeatureBanner'
import { HomeMenuWheel } from './HomeMenuWheel'
import { useHomeDecor } from './HomeDecor'
import { useCarroHome } from '../lib/carro'
import { HomeMaternidadeBanner } from './Maternidade'
import tabelinhaCard from '../assets/tabelinha-card.webp'
import calculadoraCard from '../assets/calculadora-card.webp'
import { HomeCasamentoBanner } from './HomeCasamentoBanner'
import { HomeFluirCards, requestFluirPackage } from './Fluir'

// FASE 2 · ITEM 2 — "Seu Círcula de hoje"
//
// Dashboard pessoal do destino "Início" para member e professional.
// master NÃO chega aqui (o Dashboard exige role !== 'master').
//
// Redesign da Home (item 1/3/5) — "Atividade recente" saiu (a Home não
// mostra mais publicações/conversas/atividade do Feed; o Feed continua
// intacto e acessível pela navegação). Em consequência, `usePosts` e
// `useHomeToday` deixaram de ter qualquer consumidor aqui e saíram
// também — nenhum dos dois alimentava outra coisa nesta tela.

interface HomeTodayProps {
  profile: Profile
  /** Já filtrado por papel em useCommunity (professional: só a própria). */
  communities: CommunityWithMembers[]
  discoverableCommunities: CommunityWithMembers[]
  /** Contagem real de participantes por comunidade (useCommunity.memberCounts). */
  memberCounts: Record<string, number>

  onCreateCommunity: (input: {
    name: string
    slug: string
    description: string
    cover_image_url?: string | null
  }) => Promise<{ error: string | null }>
  /** Reorganização do menu — descoberta de comunidade (antes no destino
   *  "Comunidades", removido) virou parte deste fallback. Mesmo
   *  `joinCommunity` de sempre (useCommunity), só chamado daqui agora. */
  onJoinCommunity: (communityId: string) => Promise<JoinResult>
  onNavigate: (key: NavKey) => void
  /**
   * Correção dos cards de Círculos — abre a página de UM círculo
   * específico (CircleDetail), em vez da lista genérica de Círculos.
   * Implementado pelo Dashboard: resolve a comunidade certa e seleciona
   * o círculo antes de navegar.
   */
  onOpenCircle: (circleId: string) => void
  /**
   * Etapa 5 (evolução/experiência/gamificação) — abre o formulário de
   * solicitação de novo Círculo. `undefined` (ex.: Professional, que já
   * cria Círculos direto no Painel) omite o card "Novo Círculo" da
   * faixa, sem mudar mais nada em <HomeCirclesSection>.
   */
  onRequestNewCircle?: () => void
  /**
   * C1 — quando a capa da comunidade em foco está sendo usada como hero
   * fotográfico full-bleed (renderizado pelo Dashboard atrás do
   * cabeçalho), o HomeCommunityHeader entra em modo sobreposição: só a
   * identidade da comunidade sobre a foto, sem a própria capa/card.
   */
  coverHero?: boolean
  /** Bolinhas vermelhas dos cards (ver useHomeBadges). */
  badges?: Record<string, number>
  /**
   * C2 — resumo leve já calculado pelo Dashboard (useRailSummary): o
   * próximo evento. Alimenta a faixa editorial de experiências sem
   * nenhuma consulta nova aqui.
   */
  railSummary?: {
    nextEvent: {
      id: string
      title: string
      starts_at: string
      cover_image_url: string | null
      is_online: boolean | null
    } | null
  } | null
  /** Calculadora bloqueada (a membro não tem o avulso nem o Premium). */
  calcLocked?: boolean
}

export function HomeToday({
  profile,
  communities,
  discoverableCommunities,
  memberCounts,
  onCreateCommunity,
  onJoinCommunity,
  onNavigate,
  onOpenCircle,
  onRequestNewCircle,
  coverHero = false,
  badges = {},
  railSummary = null,
  calcLocked = false,
}: HomeTodayProps) {
  const myCommunities = useMemo(
    () =>
      communities.filter((community) =>
        community.community_members.some((member) => member.profile?.id === profile.id),
      ),
    [communities, profile.id],
  )

  // Comunidade em foco: a própria (professional) ou a primeira em que a
  // usuária participa (member). MVP sem seletor multi-comunidade.
  const focusCommunity =
    profile.role === 'professional'
      ? (communities[0] ?? null)
      : (myCommunities[0] ?? null)
  const communityId = focusCommunity?.id ?? null
  // Membro bloqueado por cobrança precisa achar o caminho de regularizar
  // logo na Home (a tela antiga "Minha comunidade" saiu do menu).
  const { blocked: accessBlocked } = useCommunityAccessBlocked(profile, communityId)

  const { circles } = useCircles(communityId)

  const { items: contentItems } = useContent(communityId)
  const { issues: magazineIssues } = useMagazines(communityId)
  // Cards editoriais (Receitas/Eventos/Loja) — finalização (pedido do
  // usuário): cada card passa a destacar UM item real (a receita/produto
  // mais recente publicado; o evento já é "o próximo", via railSummary),
  // em vez de só uma contagem genérica. `contentItems`/`products` já
  // carregados acima/abaixo (sem consulta nova) e ambos já vêm ordenados
  // por created_at DESC (useContent/useProducts) — o primeiro item
  // publicado de cada tipo já É o mais recente, sem reordenar aqui.
  const featuredRecipe = useMemo(
    () => contentItems.find((item) => item.type === 'recipe' && item.status === 'published') ?? null,
    [contentItems],
  )
  const recipesCount = useMemo(
    () => contentItems.filter((item) => item.type === 'recipe' && item.status === 'published').length,
    [contentItems],
  )
  const { products } = useProducts(communityId)
  const featuredProduct = useMemo(
    () => products.find((product) => product.status === 'published') ?? null,
    [products],
  )
  const productsCount = useMemo(
    () => products.filter((product) => product.status === 'published').length,
    [products],
  )

  // Capas (só VISUAL) que a Profissional cadastrou no Painel para os
  // cards fixos de "Seu Círcula de hoje" — ver types/communityCards.ts
  // pro mapa completo chave legada -> destino atual. Sem imagem
  // cadastrada -> fallback editorial (sem foto), como sempre.
  // Correção dos cards duplicados — a chave legada 'instagram' (que
  // guardava a capa do antigo card "Círculos" nesta faixa) saiu: o
  // destino Círculos não aparece mais aqui (tem sua própria seção
  // editorial, <HomeCirclesSection>, com a capa de cada Círculo real).
  const { images: cardImagePaths } = useCommunityCardImages(communityId)
  const { home: carroHome } = useCarroHome()
  const { url: perfilCover } = useSignedImageUrl(cardImagePaths.hoje ?? null)
  const { url: helpNutriCover } = useSignedImageUrl(cardImagePaths.desafios ?? null)
  const { url: eventosCover } = useSignedImageUrl(cardImagePaths.eventos ?? null)
  const { url: lojaCover } = useSignedImageUrl(cardImagePaths.comunidade ?? null)
  const { url: cardapioCover } = useSignedImageUrl(cardImagePaths.banner_cardapio ?? null)
  const { url: planosCover } = useSignedImageUrl(cardImagePaths.banner_planos ?? null)
  const { url: planoFrente } = useSignedImageUrl(cardImagePaths.plano_frente ?? null)
  const { url: planoPremium } = useSignedImageUrl(cardImagePaths.plano_premium ?? null)
  const { url: planoMensal } = useSignedImageUrl(cardImagePaths.plano_mensal ?? null)
  const { url: planoSemestre } = useSignedImageUrl(cardImagePaths.plano_semestre ?? null)
  const { url: planoAnual } = useSignedImageUrl(cardImagePaths.plano_anual ?? null)
  const planCardImages = useMemo(
    () => ({ frente: planoFrente, premium: planoPremium, mensal: planoMensal, semestre: planoSemestre, anual: planoAnual }),
    [planoFrente, planoPremium, planoMensal, planoSemestre, planoAnual],
  )
  const { url: exerciciosCover } = useSignedImageUrl(cardImagePaths.banner_exercicios ?? null)
  const { url: diarioCover } = useSignedImageUrl(cardImagePaths.banner_diario ?? null)
  const { url: listaCover } = useSignedImageUrl(cardImagePaths.banner_lista ?? null)
  // Ajustes de navegação — capa do card "Receitas", guardada sob a chave
  // legada 'jornada' (ver types/communityCards.ts).
  const { url: receitasCover } = useSignedImageUrl(cardImagePaths.jornada ?? null)
  // Etapa 3.2 (evolução/gamificação) — capa do card "Meu Jardim", chave
  // `jardim` (migration 20261030120000, preparada e não aplicada).
  const { url: jardimCover } = useSignedImageUrl(cardImagePaths.jardim ?? null)
  const { url: assineCover } = useSignedImageUrl(cardImagePaths.menu_planos ?? null)
  const { url: conviteCover } = useSignedImageUrl(cardImagePaths.ferramenta_calendario ?? null)
  const { url: novoCirculoCover } = useSignedImageUrl(cardImagePaths.novo_circulo ?? null)
  const { url: cidadeCover } = useSignedImageUrl(cardImagePaths.banner_cidade ?? null)
  // Imagem do fim da página (guardada sob a chave 'banner_series', que não tinha mais uso).
  // Duas imagens para o fim (temas do ano): o Painel escolhe qual aparece; a 1 vai em tom areia.
  const { decor: homeDecor } = useHomeDecor(focusCommunity?.id ?? null)
  const endImage = homeDecor.end_image === 2 && cardImagePaths.banner_fim_2 ? 2 : 1
  const { url: fimCover } = useSignedImageUrl((endImage === 2 ? cardImagePaths.banner_fim_2 : cardImagePaths.banner_series) ?? null)
  // Capa do Casamento (16:9), mostrada em 4 pedaços no Início.
  const { url: casamentoCover } = useSignedImageUrl(cardImagePaths.casamento_capa ?? null)
  const { city: myCity } = useMyCity()
  const cityBadge = useCityBadge(profile.id, profile.role === 'master' || profile.role === 'professional', !!myCity)
  const { url: magazineOffice } = useSignedImageUrl(cardImagePaths.revista_escritorio ?? null)
  // Cards editoriais — a foto do PRÓPRIO item em destaque (evento/receita),
  // quando existe, prevalece sobre a capa genérica da categoria acima
  // (fallback em HomeEditorialCards.tsx); mesma assinatura de
  // EventCard.tsx/ContentCard.tsx para esses dois tipos. Produto NÃO
  // passa por aqui — ProductCard.tsx usa `cover_image_url` direto, sem
  // assinatura, então HomeEditorialCards faz o mesmo.
  const { url: nextEventCover } = useSignedImageUrl(railSummary?.nextEvent?.cover_image_url ?? null)
  const { url: featuredRecipeCover } = useSignedImageUrl(featuredRecipe?.cover_image_url ?? null)
  const { url: featuredProductCover } = useSignedImageUrl(featuredProduct?.cover_image_url ?? null)
  // Correções visuais (item 4) — banners editoriais grandes, independentes
  // das capas dos cards compactos acima (chaves *_grande, ver
  // types/communityCards.ts). Prioridade máxima em HomeEditorialCards —
  // na ausência delas, a cascata de fallback atual (foto do item em
  // destaque -> capa do card compacto) segue intocada.
  const { url: eventosCoverGrande } = useSignedImageUrl(cardImagePaths.eventos_grande ?? null)
  const { url: receitasCoverGrande } = useSignedImageUrl(cardImagePaths.jornada_grande ?? null)
  const { url: lojaCoverGrande } = useSignedImageUrl(cardImagePaths.comunidade_grande ?? null)

  const greeting = <HomeGreeting fullName={profile.full_name} onOpenWeather={() => onNavigate('tempo')} />

  // --- Sem comunidade: preserva os fallbacks do "Início" atual -------
  if (profile.role === 'professional' && communities.length === 0) {
    return (
      <div className="home">
        {greeting}
        <section className="home-section">
          <h3 className="home-section-title">Minha comunidade</h3>
          <CreateCommunityForm onCreate={onCreateCommunity} />
        </section>
      </div>
    )
  }

  if (!focusCommunity) {
    // Reorganização do menu — a descoberta de comunidade (antes um
    // destino de nav próprio, "Comunidades") vive aqui agora: é o único
    // lugar em que um Member sem nenhuma comunidade ainda precisa dela.
    // Mesmos dados (`discoverableCommunities`, já carregado por
    // useCommunity) e mesmo `onJoin` de sempre — só o local mudou.
    return (
      <div className="home">
        {greeting}
        <section className="community-card">
          <p>Você ainda não faz parte de nenhuma comunidade.</p>
        </section>
        {discoverableCommunities.length > 0 && (
          <section className="home-section">
            <h3 className="home-section-title">Descobrir comunidades</h3>
            <div className="community-grid">
              {discoverableCommunities.map((community) => (
                <CommunityView
                  key={community.id}
                  community={community}
                  memberCount={memberCounts[community.id]}
                  onJoin={() => onJoinCommunity(community.id)}
                  variant="grid"
                />
              ))}
            </div>
          </section>
        )}
      </div>
    )
  }

  // Calendário compacto — logo depois do banner grande da comunidade, com
  // a mesma linha fininha e o mesmo respiro das outras seções. Com capa, o
  // banner é desenhado pelo Dashboard ANTES desta tela, então o calendário
  // abre a Home; sem capa, o banner (cabeçalho) vem logo abaixo da
  // saudação e o calendário entra depois dele.
  // O Menu vem ANTES da agenda/relógio (pedido de 2026-11-12): ele precisa
  // aparecer primeiro na tela. Aqui ficam só os atalhos; a agenda e o relógio
  // são desenhados logo depois da faixa do Menu, mais abaixo.
  const weekCalendar = (
    <>
      {/* Antes de Tudo, Água e IMC: só ícones, de ponta a ponta, logo abaixo do banner. */}
      <HomeToolCards onNavigate={onNavigate} calcLocked={calcLocked} />
    </>
  )

  return (
    <div className="home">
      {/* Com banner, a saudação é desenhada pelo Dashboard ACIMA dele. */}
      {!coverHero && greeting}

      {coverHero && weekCalendar}

      {accessBlocked && <CommunityAccessBlockedCard communityId={focusCommunity.id} />}

      {/* Fase 10 — cabeçalho da comunidade: capa, logo, nome, profissional
          responsável e nº de participantes. "Onde estou" claro logo na
          entrada. Somente leitura.
          C1 — quando a capa vira hero fotográfico full-bleed, esta
          identidade é renderizada pelo Dashboard DENTRO do hero (sobre a
          foto); aqui ela sai para não duplicar. */}
      {!coverHero && (
        <HomeCommunityHeader community={focusCommunity} profileId={profile.id} />
      )}

      {!coverHero && weekCalendar}

      <HomeGroupTitle>Hoje</HomeGroupTitle>

      {/* Redesign da Home (item 3) — "Seu Círcula de hoje": destinos fixos
          de navegação (Meu Perfil, Help Nutri, Eventos, Loja, Receitas),
          sempre presentes. "Círculos" não entra aqui — tem a própria
          seção editorial abaixo (<HomeCirclesSection>). */}
      <HomeExperienceStrip
        nextEvent={railSummary?.nextEvent ?? null}
        perfilCover={perfilCover}
        helpNutriCover={helpNutriCover}
        jardimCover={jardimCover}
        assineCover={assineCover}
        conviteCover={conviteCover}
        badges={badges}
        onNavigate={onNavigate}
      />

      {/* Agenda e relógio: logo abaixo do Menu. */}
      <hr className="home-section-divider" />
      <m.div className="home-time" {...inViewOnce} variants={riseVariants}>
        <HomeWeekCalendar onOpen={() => onNavigate('agenda')} profileId={profile.id} />
        <button
          type="button"
          className="home-clock-open"
          onClick={() => onNavigate('relogio')}
          aria-label="Abrir o relógio do mundo"
        >
          <AnalogClock />
        </button>
      </m.div>

      {/* Ajustes visuais (item 1) — linha fininha entre as 3 seções. Só
          antes de Círculos quando a seção realmente renderiza algo
          (HomeCirclesSection devolve null sem círculo cadastrado) —
          nunca um separador "órfão" antes de uma seção vazia. */}
      {circles.length > 0 && <hr className="home-section-divider" />}

      {/* C3 — Círculos da comunidade como coleção editorial, logo após a
          faixa de experiências. Só dados existentes (useCircles já
          instanciado). Correção dos cards de Círculos — abrir leva
          direto à página DAQUELE círculo (CircleDetail), onde seguir/
          deixar de seguir continua disponível; o card deixou de ter
          botão de Entrar/Sair próprio. */}
      <HomeCirclesSection
        circles={circles}
        onOpen={onOpenCircle}
        onRequestNewCircle={onRequestNewCircle}
        newCircleCover={novoCirculoCover}
        newCircleBadge={badges['novo-circulo'] ?? 0}
      />

      {/* "Na minha cidade": depois dos Círculos e antes de "Descobrir". */}
      <HomeCityCard city={myCity} image={cidadeCover} badge={cityBadge.total} onOpen={() => onNavigate('cidade')} />

      <div className="home-flower-zone">
      <HomeGroupTitle>Descobrir</HomeGroupTitle>
      <HomeMagazineStrip
        issues={magazineIssues}
        officeImage={magazineOffice}
        manager={
          profile.role === 'professional' ? (
            <MagazineManager communityId={focusCommunity.id} profileId={profile.id} />
          ) : undefined
        }
      />

      {/* Pedido do usuário — cards editoriais de Receitas/Eventos/Loja,
          depois da faixa do Instagram (ver HomeEditorialCards.tsx).
          Vitrines de conteúdo em destaque: cada um mostra UM item real
          (a foto/dados do próprio evento/receita/produto), não mais só
          um rótulo genérico de categoria — essa é a diferença proposital
          em relação aos atalhos compactos de "Seu Círcula de hoje", que
          continuam levando aos mesmos destinos. */}
      <hr className="home-section-divider" />
      <HomeEditorialCards
        receitasCover={receitasCover}
        eventosCover={eventosCover}
        lojaCover={lojaCover}
        eventosCoverGrande={eventosCoverGrande}
        receitasCoverGrande={receitasCoverGrande}
        lojaCoverGrande={lojaCoverGrande}
        nextEvent={railSummary?.nextEvent ?? null}
        nextEventCover={nextEventCover}
        recipesCount={recipesCount}
        featuredRecipe={featuredRecipe}
        featuredRecipeCover={featuredRecipeCover}
        productsCount={productsCount}
        featuredProduct={featuredProduct ? { ...featuredProduct, cover_image_url: featuredProductCover } : null}
        onNavigate={onNavigate}
      />

      <HomeMenuWheel onNavigate={onNavigate} imagePaths={cardImagePaths} carro={carroHome?.settings ?? null} />

      <HomeGroupTitle>Para você</HomeGroupTitle>
      <div className="home-pair">
        <HomeMenuBanner image={cardapioCover} onOpen={() => onNavigate('cardapio')} />
        <span className="home-pair-dot" aria-hidden="true" />
        <HomeGratitudeCard image={listaCover} onOpen={() => onNavigate('lista')} title="Lista de Compras" eyebrow="Tudo à mão no mercado" wrapClassName="gratitude-card-wrap--lista" />
      </div>

      <div className="home-pair home-pair--feature">
        <HomeFeatureBanner
          title={<>Se exercite<br />em casa</>}
          wrapClass="hfb--diary"
          eyebrow="Mexa-se"
          copy="Treino montado na hora, no seu tempo, com os materiais que você tem."
          image={exerciciosCover}
          label="Se exercite em casa"
          onOpen={() => onNavigate('exercicios')}
        />
        <span className="home-pair-dot" aria-hidden="true" />
        <HomeFeatureBanner
          title={<>Diário da<br />Gratidão</>}
          titleClass="menu-banner-title--small"
          wrapClass="hfb--series"
          eyebrow="Um minuto de gratidão"
          copy="Orações e seus registros do dia"
          image={diarioCover}
          label="Diário da Gratidão"
          onOpen={() => onNavigate('diario')}
        />
      </div>

      {/* Tabelinha de Menstruação e Calculadora de Alimentos (02/12/2026): dois cards redondos, título em cima. */}
      <div className="home-redondos">
        <button type="button" className="home-redondo" onClick={() => onNavigate('tabelinha')}>
          <span className="home-redondo-titulo">Tabelinha de Menstruação</span>
          <span className="home-redondo-img">
            <img src={tabelinhaCard} alt="" loading="lazy" decoding="async" />
          </span>
        </button>
        <button type="button" className="home-redondo" onClick={() => onNavigate('calculadora')}>
          <span className="home-redondo-titulo">Calculadora de Alimentos</span>
          <span className="home-redondo-img">
            <img src={calculadoraCard} alt="" loading="lazy" decoding="async" />
          </span>
        </button>
      </div>

      {/* Maternidade: linha, um respiro e a faixa desenhada de ponta a ponta (abre Mom e Baby). */}
      <h3 className="home-mat-title">Maternidade</h3>
      <hr className="home-section-divider home-section-divider--mat" />
      <HomeMaternidadeBanner onOpen={() => onNavigate('maternidade')} />

      {/* Casamento: a capa cadastrada no Painel, dividida em 4 pedaços. */}
      <HomeGroupTitle>Casamento</HomeGroupTitle>
      <HomeCasamentoBanner image={casamentoCover} onOpen={() => onNavigate('casamento')} />

      <hr className="home-section-divider home-section-divider--cas-fluir" />

      {/* Fluir & Florescer: os 3 pacotes de emagrecimento (Saiba mais pelo WhatsApp). */}
      <HomeFluirCards
        communityId={focusCommunity.id}
        onOpen={(position) => {
          requestFluirPackage(position)
          onNavigate('fluir')
        }}
      />

      <hr className="home-section-divider" />

      <HomePlansCard image={planosCover} cardImages={planCardImages} onOpen={() => onNavigate('planos')} />

      <HomePartnersStrip
        communityId={focusCommunity.id}
        onOpenListing={(id) => {
          requestCityListing(id)
          onNavigate('cidade')
        }}
      />

      <div className={`home-end${fimCover ? ' home-end--photo' : ''}${homeDecor.end_text_color ? ` home-end--texto-${homeDecor.end_text_color}` : ''}`}>
        {fimCover && <img className={`home-end-photo${endImage === 1 ? ' home-end-photo--areia' : ''}`} src={fimCover} alt="" loading="lazy" decoding="async" />}
        <div className="home-end-content">
          <hr className="home-section-divider" />
          <HomeFooter />
          <button type="button" className="home-feedback-btn" onClick={() => onNavigate('feedback')}>
            <span>Encontrou algum problema?</span>
            <span>Me notifique!</span>
          </button>
          <p className="home-institutional-note">
            O Círcula é um espaço de cuidado e amizade entre mulheres.
          </p>
          {/* Depois de tudo: Dólar, Euro, Bitcoin e Ethereum no estilo painel da bolsa. */}
          <HomeQuotesTicker onOpen={() => onNavigate('cotacoes')} />
        </div>
      </div>
      </div>
    </div>
  )
}
