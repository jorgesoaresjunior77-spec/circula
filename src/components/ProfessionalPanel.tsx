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
import type {
  AddMemberResult,
  CommunityUpdateInput,
  CommunityWithMembers,
  InviteMemberResult,
} from '../types/community'

// Painel profissional (item 5/6) — "Participantes" deixou de ser aba
// própria: a gestão de participantes agora mora dentro de "Visão geral"
// (ver render abaixo, seção com id="panel-participants-section").
// "Recebimentos" também deixou de ser aba própria: virou uma sub-aba
// interna de "Assinaturas" (ver `assinaturasSubTab`). As duas chaves
// seguem existindo no tipo só para o `onOpenTab` dos KPIs de
// ProfessionalDashboard continuar funcionando sem mudar lá.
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

const TABS: { key: PanelTab; label: string }[] = [
  { key: 'visao', label: 'Visão geral' },
  { key: 'usuarias', label: 'Usuárias' },
  { key: 'agenda', label: 'Agenda de conteúdos' },
  { key: 'publicacoes', label: 'Publicações' },
  { key: 'cidade', label: 'Na minha cidade' },
  { key: 'feedback', label: 'Problemas e sugestões' },
  { key: 'imagens', label: 'Imagens da comunidade' },
  { key: 'parceiros', label: 'Parceiros e cupons' },
  { key: 'metricas', label: 'Métricas' },
  { key: 'assinaturas', label: 'Assinaturas' },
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

  // Item 5 — "Participantes" não é mais uma aba própria: os KPIs/atalhos
  // de ProfessionalDashboard (onOpenTab('participantes')) continuam
  // chamando com a mesma chave de sempre, mas aqui ela vira "ficar em
  // Visão geral e rolar até a seção de participantes" em vez de trocar
  // de aba. "Recebimentos" idem — vira sub-aba dentro de "Assinaturas".
  function handleOpenTab(tab: string) {
    if (tab === 'participantes') {
      setActiveTab('visao')
      requestAnimationFrame(() => {
        document
          .getElementById('panel-participants-section')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
      return
    }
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
    setActiveTab(tab as PanelTab)
  }

  const cityBadge = useCityBadge(profileId, true, true)

  return (
    <section className="community-card community-card--quiet professional-panel">
      <header className="panel-head">
        <p className="panel-head-eyebrow">{community.name}</p>
        <h3>Painel da comunidade</h3>
        {onNavigate && (
          <button type="button" className="panel-head-link" onClick={() => onNavigate('inspiracoes')}>
            Mensagens do dia
          </button>
        )}
      </header>

      {/* Convite por WhatsApp em destaque, logo abaixo do título e em qualquer aba. */}
      <PanelInviteCta communityId={communityId} communityName={community.name} />

      <div className="panel-tabs">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`panel-tab${activeTab === tab.key ? ' panel-tab--active' : ''}`}
            onClick={(e) => {
              setActiveTab(tab.key)
              // A barra de abas rola para o lado: deixa a aba escolhida à vista.
              e.currentTarget.scrollIntoView?.({ inline: 'center', block: 'nearest', behavior: 'smooth' })
            }}
          >
            {tab.label}
            {((tab.key === 'cidade' && cityBadge.total > 0) || (tab.key === 'feedback' && (cityBadge.admin.feedback ?? 0) > 0)) && <span className="notif-dot notif-dot--mini panel-tab-dot" aria-label="Novidades" />}
          </button>
        ))}
      </div>

      {activeTab === 'visao' && (
        <div className="panel-tab-content">
          <ProfessionalDashboard
            community={community}
            profileId={profileId}
            onOpenTab={handleOpenTab}
            onUpdateCommunity={onUpdateCommunity}
          />

          {/* Item 5 — Participantes deixou de ser aba própria: os dados
              gerais (acima) vêm primeiro, a gestão de participantes fica
              numa seção clara, separada, logo abaixo. Mesmo componente,
              mesmas props/handlers de sempre — só o local de montagem
              mudou. `id` é o alvo do scroll de `handleOpenTab`. */}
          <section
            id="panel-participants-section"
            className="panel-overview-section-divider"
            aria-label="Participantes"
          >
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
