// A frase do dia (popup) só aparece logo depois de um login feito agora — não ao recarregar a
// página nem ao reabrir o app com a sessão guardada (pedido de 01/12/2026). O App marca quando a
// pessoa estava deslogada e entrou; a marca vive só na memória (recarregar apaga) e sai quando a
// frase do dia já foi mostrada (ou não havia frase).
let fresh = false

export function markFreshLogin(): void {
  fresh = true
}

export function isFreshLogin(): boolean {
  return fresh
}

export function clearFreshLogin(): void {
  fresh = false
}
