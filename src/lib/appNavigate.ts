// Navegação de qualquer lugar do app (ex.: botão da "Dica do Círcula" num post do Feed ou de um Círculo).
// Quem dispara manda a chave da tela (NavKey); o Dashboard escuta e abre a tela.
export const NAVIGATE_EVENT = 'circula:navigate'

export function navigateTo(key: string): void {
  window.dispatchEvent(new CustomEvent(NAVIGATE_EVENT, { detail: key }))
}
