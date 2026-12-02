import type { ComponentType } from 'react'

export type NavKey =
  | 'inicio'
  | 'feed'
  // 'comunidades' permanece no tipo (mesmo padrão de 'salvos' abaixo):
  // reorganização do menu removeu o destino — gestão de comunidade
  // mora no Painel, Member chega ao conteúdo pelo Feed — mas nenhum
  // componente/hook que dependa do tipo precisa mudar. Nunca mais
  // empurrado para `navItems` em Dashboard.tsx.
  | 'comunidades'
  | 'circulos'
  | 'eventos'
  | 'receitas'
  | 'cardapio'
  | 'exercicios'
  | 'series'
  | 'viagens'
  | 'cidade'
  | 'diario'
  | 'jardim'
  | 'agenda'
  | 'agua'
  | 'imc'
  | 'planos'
  | 'convite'
  | 'playlist'
  | 'tempo'
  | 'relogio'
  | 'ajuda'
  | 'antes-de-tudo'
  | 'leitura'
  | 'respiracao'
  | 'wellness'
  | 'lista'
  | 'inspiracoes'
  // 'salvos' permanece no tipo: destino desativado da navegação primária
  // na Fase 1 (Módulo 7 despriorizado), código mantido dormente.
  | 'salvos'
  | 'mensagens'
  | 'painel'
  | 'nutri'
  | 'loja'
  | 'perfil'
  | 'feedback'
  | 'passo-a-passo'
  | 'tabelinha'
  | 'casa'
  | 'calculadora'
  | 'carro'
  | 'financas'
  | 'rachei'
  | 'cotacoes'
  | 'maternidade'
  | 'mom'
  | 'baby'
  | 'casamento'
  | 'fluir'

export interface NavItem {
  key: NavKey
  label: string
  Icon: ComponentType<{ size?: number; className?: string }>
  /** Decide quais destinos aparecem na cápsula fixa do mobile (os demais
   *  continuam alcançáveis pelos cards da Home e pelos chips do desktop
   *  — ver HomeExperienceStrip). Calculado por papel no Dashboard. */
  inBottomNav: boolean
}

interface PrimaryNavProps {
  items: NavItem[]
  active: NavKey
  onNavigate: (key: NavKey) => void
  /** Contadores opcionais por destino (ex.: mensagens não lidas). */
  badges?: Partial<Record<NavKey, number>>
}

/**
 * Navegação primária do Círcula — sem menu lateral e sem folha de
 * overflow.
 *
 * Ajustes de navegação (item 1) — o botão "Menu" (três risquinhos) e a
 * folha "Mais" saíram por completo: a barra inferior fixa do mobile
 * (cápsula flutuante, estilo Netflix/Prime Video) é a ÚNICA navegação
 * principal, com exatamente os destinos marcados `inBottomNav` (Início/
 * Feed/Painel/Perfil para quem tem Painel; Início/Feed/Perfil para as
 * demais). Os destinos que não cabem na cápsula (Círculos, Eventos,
 * Loja, Receitas, Mensagens) continuam acessíveis pelos cards fixos de
 * "Hoje no Círcula" na Home (HomeExperienceStrip) — nenhuma tela ficou
 * sem acesso, só mudou o caminho. No desktop (>= 1024px), `.topnav-list`
 * continua mostrando todos os destinos como chips, inalterada.
 */
export function PrimaryNav({ items, active, onNavigate, badges }: PrimaryNavProps) {
  // 01/12/2026: o Feed fica sempre no meio da cápsula, com o mesmo tanto de botões de cada lado.
  const inBottom = items.filter((item) => item.inBottomNav)
  const feedItem = inBottom.find((item) => item.key === 'feed')
  const others = inBottom.filter((item) => item.key !== 'feed')
  const bottomItems = feedItem
    ? [...others.slice(0, Math.floor(others.length / 2)), feedItem, ...others.slice(Math.floor(others.length / 2))]
    : others

  function badgeFor(key: NavKey) {
    const count = badges?.[key] ?? 0
    if (count <= 0) return null
    return <span className="nav-badge">{count > 99 ? '99+' : count}</span>
  }

  return (
    <nav className="topnav" aria-label="Navegação principal">
      {/* Desktop — lista única de destinos, chips compactos. */}
      <ul className="topnav-list">
        {items.map((item) => (
          <li key={item.key}>
            <button
              type="button"
              id={`tour-nav-desktop-${item.key}`}
              className={`topnav-item${active === item.key ? ' topnav-item--active' : ''}`}
              aria-current={active === item.key ? 'page' : undefined}
              title={item.label}
              onClick={() => onNavigate(item.key)}
            >
              <span className="nav-icon-wrap">
                <item.Icon size={14} />
                {badgeFor(item.key)}
              </span>
              <span className="topnav-label">{item.label}</span>
            </button>
          </li>
        ))}
      </ul>

      {/* Mobile (< 1024px) — cápsula flutuante fixa, única navegação. */}
      <div className="bottom-nav">
        <ul className="bottom-nav-list">
          {bottomItems.map((item) => {
            // Feed é o destino central da cápsula — ícone um pouco maior
            // e mais escuro que os demais (diferença sutil).
            const isFeed = item.key === 'feed'
            return (
              <li key={item.key}>
                <button
                  type="button"
                  id={`tour-nav-mobile-${item.key}`}
                  className={`bottom-nav-item${active === item.key ? ' bottom-nav-item--active' : ''}${isFeed ? ' bottom-nav-item--feed' : ''}`}
                  aria-current={active === item.key ? 'page' : undefined}
                  onClick={() => onNavigate(item.key)}
                >
                  <span className="nav-icon-wrap">
                    {isFeed ? (
                      // Feed como ícone de app (quadrado arredondado com contorno, em relevo).
                      <span className="feed-app-tile">
                        <item.Icon size={22} />
                      </span>
                    ) : (
                      <item.Icon size={22} />
                    )}
                    {badgeFor(item.key)}
                  </span>
                  {/* Feed só com o ícone (o nome fica para leitores de tela). */}
                  <span className={`bottom-nav-label${isFeed ? ' sr-only' : ''}`}>{item.label}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </nav>
  )
}
