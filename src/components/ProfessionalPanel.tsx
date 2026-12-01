import { FreeAccessPanel } from './FreeAccessPanel'
import { useEffect, useState } from 'react'
import { UsersPanel } from './UsersPanel'
import { PartnersManager } from './PartnersManager'
import { PANEL_TAB_EVENT, takePanelTab } from '../lib/panelTab'
import { useCityBadge } from '../hooks/useCity'
import { CommunityMetricsPanel } from './CommunityMetricsPanel'
import { SubscriptionPanel } from './SubscriptionPanel'
import { CommunityPriceSettings } from './CommunityPriceSettings'
import { RevenuePanel } from './RevenuePanel'
import { ProfessionalDashboard } from './ProfessionalDashboard'
import { CommunityMembersPanel } from './CommunityMembersPanel'
import { PostsModerationPanel } from './PostsModerationPanel'
import { CityAdminPanel } from './CityAdminPanel'
import { PanelImagesTab } from './PanelImagesTab'
import { FeedbackInbox } from './FeedbackInbox'
import { ContentSchedulePanel } from './ContentSchedulePanel'
import { PanelInviteCta } from './PanelInviteCta'
import {
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClipboardIcon,
  CommunitiesIcon,
  FeedIcon,
  HelpIcon,
  PhotoIcon,
  SparkleIcon,
  StoreIcon,
  UserIcon,
  WalletIcon,
} from './icons'
import type { ReactNode } from 'react'
import type {
  AddMemberResult,
  CommunityUpdateInput,
  CommunityWithMembers,
  InviteMemberResult,
} from '../types/community'

// Painel profissional (reorganizado em 01/12/2026). Antes eram 10 abas numa faixa que rolava para o lado;
// agora a tela inicial do Painel mostra o resumo (Visão geral) e atalhos em 4 grupos — Pessoas, Conteúdo,
// Vendas e parceiros, Resultados. Cada atalho abre a sua seção, com "Voltar ao Painel" no alto.
// "Recebimentos" continua como sub-aba de Assinaturas. As chaves antigas continuam valendo para o sino
// e para os atalhos do resumo (onOpenTab).
type PanelTab =
  | 'visao'
  | 'agenda'
  | 'participantes'
  | 'publicacoes'
  | 'cidade'
  | 'feedback'
  | 'carro'
  | 'eventos'
  | 'jardim'
  | 'circulos'
  | 'conteudo'
  | 'imagens'
  | 'metricas'
  | 'produtos'
  | 'assinaturas'
  | 'recebimentos'
  | 'usuarias'
  | 'parceiros'

interface Section {
  key: PanelTab
  label: string
  desc: string
  icon: ReactNode
}

const GROUPS: { title: string; items: Section[] }[] = [
  {
    title: 'Pessoas',
    items: [
      { key: 'usuarias', label: 'Usuárias', desc: 'Todas, por plano e idade; pacientes para liberar', icon: <UserIcon size={22} /> },
      { key: 'participantes', label: 'Participantes', desc: 'Pedidos para entrar, convites e bloqueios', icon: <CommunitiesIcon size={22} /> },
      { key: 'feedback', label: 'Problemas e sugestões', desc: 'O que as participantes enviaram', icon: <HelpIcon size={22} /> },
    ],
  },
  {
    title: 'Conteúdo',
    items: [
      { key: 'agenda', label: 'Agenda de conteúdos', desc: 'O que publicar em cada dia', icon: <CalendarIcon size={22} /> },
      { key: 'publicacoes', label: 'Publicações', desc: 'Moderar o que saiu no Feed', icon: <FeedIcon size={22} /> },
      { key: 'imagens', label: 'Imagens da comunidade', desc: 'Topo, cards, capas e fim da página', icon: <PhotoIcon size={22} /> },
    ],
  },
  {
    title: 'Vendas e parceiros',
    items: [
      { key: 'assinaturas', label: 'Assinaturas', desc: 'Acesso grátis, assinaturas e recebimentos', icon: <WalletIcon size={22} /> },
      { key: 'parceiros', label: 'Parceiros e cupons', desc: 'Logos da faixa e cupons de desconto', icon: <SparkleIcon size={22} /> },
      { key: 'cidade', label: 'Na minha cidade', desc: 'Estabelecimentos, pedidos e categorias', icon: <StoreIcon size={22} /> },
    ],
  },
  {
    title: 'Resultados',
    items: [{ key: 'metricas', label: 'Métricas', desc: 'Acessos, engajamento e humor', icon: <ClipboardIcon size={22} /> }],
  },
]

const TABS: { key: PanelTab; label: string }[] = [
  { key: 'visao', label: 'Visão geral' },
  ...GROUPS.flatMap((g) => g.items.map(({ key, label }) => ({ key, label }))),
]

type AssinaturasSubTab = 'assinaturas' | 'recebimentos'

const ASSINATURAS_SUBTABS: { key: AssinaturasSubTab; label: string }[] = [
  { key: 'assinaturas', label: 'Assinaturas' },
  { key: 'recebimentos', label: 'Recebimentos' },
]

interface ProfessionalPanelProps {
  communityId: string
  /** Comunidade já carregada (useCommunity) — usada pela aba Visão geral. */
  community: CommunityWithMembers
  profileId: string
  onFeedRefresh: () => void
  /** RPCs approve/reject_membership_request via useCommunity (16.2.3-C). */
  onApproveMembership: (communityId: string, profileId: string) => Promise<{ error: string | null }>
  onRejectMembership: (communityId: string, profileId: string) => Promise<{ error: string | null }>
  /** 16.2.3-G — salva informações básicas da comunidade (useCommunity.updateCommunity). */
  onUpdateCommunity: (
    communityId: string,
    patch: CommunityUpdateInput,
  ) => Promise<{ error: string | null }>
  /** Reorganização do menu — Convite/Adição direta de membro (antes no
   *  destino "Comunidades", removido) moram na aba Participantes.
   *  Mesmos handlers de useCommunity, só repassados por aqui agora. */
  onInviteMember: (email: string, fullName: string) => Promise<InviteMemberResult>
  onAddMember: (email: string) => Promise<AddMemberResult>
  /** Eventos, Meu Jardim, Círculos e Loja agora têm o cadastro dentro da
   *  própria página; atalhos antigos do painel levam até lá. */
  onNavigate?: (key: 'eventos' | 'jardim' | 'circulos' | 'loja' | 'inspiracoes') => void
}

export function ProfessionalPanel({
  communityId,
  community,
  profileId,
  onApproveMembership,
  onRejectMembership,
  onUpdateCommunity,
  onInviteMember,
  onAddMember,
  onNavigate,
}: ProfessionalPanelProps) {
  const [activeTab, setActiveTab] = useState<PanelTab>(() => {
    const pedida = takePanelTab()
    return pedida && TABS.some((t) => t.key === pedida) ? (pedida as PanelTab) : 'visao'
  })
  // O sino (ex.: "Sou paciente") pode pedir uma aba com o Painel já aberto.
  useEffect(() => {
    function onTab(e: Event) {
      const tab = (e as CustomEvent<string>).detail
      if (TABS.some((t) => t.key === tab)) {
        takePanelTab()
        setActiveTab(tab as PanelTab)
      }
    }
    window.addEventListener(PANEL_TAB_EVENT, onTab)
    return () => window.removeEventListener(PANEL_TAB_EVENT, onTab)
  }, [])
  const [assinaturasSubTab, setAssinaturasSubTab] = useState<AssinaturasSubTab>('assinaturas')

  // Abrir uma seção leva ao alto do Painel, para ela começar do começo.
  function openSection(tab: PanelTab) {
    setActiveTab(tab)
    requestAnimationFrame(() => {
      document.getElementById('panel-top')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  // "Recebimentos" é sub-aba de Assinaturas; Eventos, Jardim, Círculos e Loja têm o cadastro na própria página.
  function handleOpenTab(tab: string) {
    if (tab === 'recebimentos') {
      setActiveTab('assinaturas')
      setAssinaturasSubTab('recebimentos')
      return
    }
    const moved: Record<string, 'eventos' | 'jardim' | 'circulos' | 'loja'> = {
      eventos: 'eventos',
      jardim: 'jardim',
      circulos: 'circulos',
      produtos: 'loja',
    }
    if (moved[tab] && onNavigate) {
      onNavigate(moved[tab])
      return
    }
    if (!TABS.some((t) => t.key === tab)) return
    openSection(tab as PanelTab)
  }

  const cityBadge = useCityBadge(profileId, true, true)
  const pendingMembers = community.community_members.filter((m) => m.status === 'pending').length
  const badgeOf = (key: PanelTab): number =>
    key === 'cidade' ? cityBadge.total : key === 'feedback' ? (cityBadge.admin.feedback ?? 0) : key === 'participantes' ? pendingMembers : 0
  const current = TABS.find((t) => t.key === activeTab)

  return (
    <section id="panel-top" className="community-card community-card--quiet professional-panel">
      <header className="panel-head">
        <p className="panel-head-eyebrow">{community.name}</p>
        <h3>Painel da comunidade</h3>
        {onNavigate && (
          <button type="button" className="panel-head-link" onClick={() => onNavigate('inspiracoes')}>
            Mensagens do dia
          </button>
        )}
      </header>

      {activeTab === 'visao' ? (
        <>
          {/* Convite por WhatsApp em destaque na tela inicial do Painel. */}
          <PanelInviteCta communityId={communityId} communityName={community.name} />

          {/* Atalhos do Painel, em grupos (substituem a faixa de abas). */}
          <nav className="panel-menu" aria-label="Seções do Painel">
            {GROUPS.map((g) => (
              <div key={g.title} className="panel-menu-group">
                <p className="panel-menu-title">{g.title}</p>
                <div className="panel-menu-grid">
                  {g.items.map((it) => {
                    const n = badgeOf(it.key)
                    return (
                      <button key={it.key} type="button" className="panel-menu-card" onClick={() => openSection(it.key)}>
                        <span className="panel-menu-icon" aria-hidden="true">{it.icon}</span>
                        <span className="panel-menu-text">
                          <strong>{it.label}</strong>
                          <small>{it.desc}</small>
                        </span>
                        {n > 0 && <span className="panel-menu-badge" aria-label={`${n} pendentes`}>{n > 99 ? '99+' : n}</span>}
                        <ChevronRightIcon size={18} className="panel-menu-chevron" />
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </nav>
        </>
      ) : (
        <div className="panel-section-bar">
          <button type="button" className="panel-back" onClick={() => openSection('visao')}>
            <ChevronLeftIcon size={18} /> Painel
          </button>
          <h4 className="panel-section-title">{current?.label ?? ''}</h4>
        </div>
      )}

      {activeTab === 'visao' && (
        <div className="panel-tab-content">
          <ProfessionalDashboard
            community={community}
            profileId={profileId}
            onOpenTab={handleOpenTab}
            onUpdateCommunity={onUpdateCommunity}
          />
        </div>
      )}

      {activeTab === 'participantes' && (
        <div className="panel-tab-content">
          {/* `id` é o alvo do sino de "pedido para entrar". */}
          <section id="panel-participants-section" aria-label="Participantes">
            {/* 16.2.3-C/D — roster por status (Todas/Ativas/Pendentes/Bloqueadas).
                "Ativas" mantém o ParticipantsPanel (RPC community_participants_overview);
                "Pendentes"/"Bloqueadas" leem community.community_members já carregado.
                Aprovar/rejeitar segue nas RPCs approve/reject_membership_request. */}
            <CommunityMembersPanel
              communityId={communityId}
              community={community}
              onApprove={onApproveMembership}
              onReject={onRejectMembership}
              onInvite={onInviteMember}
              onAdd={onAddMember}
            />
          </section>

        </div>
      )}

      {activeTab === 'usuarias' && (
        <div className="panel-tab-content">
          <UsersPanel communityId={communityId} />
        </div>
      )}

      {activeTab === 'parceiros' && (
        <div className="panel-tab-content">
          {/* 01/12/2026: parceiros e cupons saíram de Imagens da comunidade e ganharam aba própria. */}
          <p className="home-muted panel-parceiros-note">
            Cadastre o parceiro (logo, foto, Instagram, site) e depois toque nele para criar os cupons de desconto:
            código, tipo de desconto, limite por pessoa e validade. Os logos aparecem na faixa de parceiros do Início.
          </p>
          <PartnersManager communityId={communityId} profileId={profileId} />
        </div>
      )}

      {activeTab === 'agenda' && (
        <div className="panel-tab-content">
          <ContentSchedulePanel communityId={communityId} />
          {/* 30/11/2026: sem cadastro manual de recados; a biblioteca do Feed (5h) e dos Círculos (4h) fica no banco */}
          <p className="home-muted panel-recados-note">
            Recados automáticos: todo dia às 5h no Feed e às 4h em cada Círculo, assinados pela Nutri Marluce, pelo Círcula ou pelo
            Fluir &amp; Florescer, sorteados de uma biblioteca com mais de 160 mensagens, sem repetir em pouco tempo. Às 18h sai a Dica do
            Círcula.
          </p>
        </div>
      )}

      {activeTab === 'publicacoes' && (
        <div className="panel-tab-content">
          <PostsModerationPanel communityId={communityId} />
        </div>
      )}

      {activeTab === 'cidade' && (
        <div className="panel-tab-content">
          <CityAdminPanel uid={profileId} />
        </div>
      )}

      {activeTab === 'feedback' && (
        <div className="panel-tab-content">
          <FeedbackInbox onChanged={() => void cityBadge.reload()} />
        </div>
      )}

      {activeTab === 'imagens' && (
        <div className="panel-tab-content panel-images-sections">
          <PanelImagesTab communityId={communityId} profileId={profileId} onOpenCity={() => setActiveTab('cidade')} />
        </div>
      )}

      {activeTab === 'metricas' && (
        <div className="panel-tab-content">
          <CommunityMetricsPanel communityId={communityId} />
        </div>
      )}

      {activeTab === 'assinaturas' && (
        <div className="panel-tab-content">
          {/* Item 6 — Assinaturas e Recebimentos viraram uma única opção
              no Painel, com sub-abas internas. Mesmos componentes,
              mesmos dados/cálculos/regras financeiras de sempre — só a
              navegação (uma aba a menos) mudou. */}
          <header className="plans-hero">
            <p className="plans-eyebrow">Sua comunidade</p>
            <h2>Planos e assinaturas</h2>
            <p className="plans-lead">
              Dê acesso gratuito às suas pacientes, acompanhe as assinaturas, defina o preço da comunidade e veja o que você recebe. A página que a membro vê fica em Planos, no Início.
            </p>
          </header>
          <div className="panel-subtabs">
            {ASSINATURAS_SUBTABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={`panel-subtab${assinaturasSubTab === tab.key ? ' panel-subtab--active' : ''}`}
                onClick={() => setAssinaturasSubTab(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {assinaturasSubTab === 'assinaturas' && (
            <>
              {/* Os pacotes pagos (Help Nutri, avulsos, Premium) são liberados sozinhos quando o Asaas confirma o
                  pagamento; aqui fica só o acesso gratuito que a nutri dá às pacientes (29/11/2026). */}
              <FreeAccessPanel community={community} />
              <SubscriptionPanel subject="platform" />
              {/* Sem repasse: todo o valor é da plataforma (2026-12), então não há
                  conta Asaas da profissional para conectar. */}
              {/* FASE 16.1-P — preço da assinatura da própria comunidade
                  (piso R$ 14,90, validado no servidor). */}
              <CommunityPriceSettings communityId={communityId} />
            </>
          )}

          {assinaturasSubTab === 'recebimentos' && (
            // FASE P1-A/P1-D — extrato de recebimentos da comunidade (só
            // leitura): consolida assinaturas (subscription_payouts) e
            // vendas de produto da Loja (product_payouts).
            <RevenuePanel communityId={communityId} communityName={community.name} />
          )}
        </div>
      )}
    </section>
  )
}
