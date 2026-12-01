// Pedido para o Painel abrir numa aba específica (ex.: o sino de "Sou paciente" abre Usuárias).
// Guardado na sessão porque o Painel pode ainda não estar montado quando o pedido acontece.

export const PANEL_TAB_EVENT = 'circula:panel-tab'
const KEY = 'circula:panel-tab'

export function requestPanelTab(tab: string) {
  try {
    sessionStorage.setItem(KEY, tab)
  } catch {
    /* sem storage: o evento abaixo ainda funciona se o Painel já estiver aberto */
  }
  window.dispatchEvent(new CustomEvent(PANEL_TAB_EVENT, { detail: tab }))
}

/** Lê e apaga o pedido pendente (uma vez só). */
export function takePanelTab(): string | null {
  try {
    const t = sessionStorage.getItem(KEY)
    if (t) sessionStorage.removeItem(KEY)
    return t
  } catch {
    return null
  }
}
