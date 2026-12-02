// Navegação de qualquer lugar do app (ex.: botão da "Dica do Círcula" num post do Feed ou de um Círculo).
// Quem dispara manda a chave da tela (NavKey); o Dashboard escuta e abre a tela.
export const NAVIGATE_EVENT = 'circula:navigate'

export function navigateTo(key: string): void {
  window.dispatchEvent(new CustomEvent(NAVIGATE_EVENT, { detail: key }))
}

// Abrir o perfil de uma pessoa de qualquer lugar (ex.: fotos de quem visitou o meu perfil).
export const OPEN_PROFILE_EVENT = 'circula:open-profile'

export function openProfile(profileId: string): void {
  window.dispatchEvent(new CustomEvent(OPEN_PROFILE_EVENT, { detail: profileId }))
}
