// Campo de dinheiro sempre em reais (pedido de 30/11/2026): a pessoa digita só os números e o campo
// mostra no formato brasileiro, com ponto no milhar e vírgula nos centavos. Ex.: 123456 -> "1.234,56".

/** Formata enquanto digita: só os dígitos contam, os dois últimos são os centavos. */
export function maskReais(input: string): string {
  const digits = input.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 13)
  if (!digits) return ''
  const cents = digits.padStart(3, '0')
  const inteiro = cents.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${inteiro},${cents.slice(-2)}`
}

/** Centavos -> texto do campo ("1.234,56"). */
export function centavosParaCampo(cents: number | null | undefined): string {
  if (cents == null || !Number.isFinite(cents)) return ''
  return maskReais(String(Math.round(cents)))
}

/** Texto do campo ("1.234,56") -> centavos. */
export function campoParaCentavos(text: string): number | null {
  const digits = text.replace(/\D/g, '')
  return digits ? Number(digits) : null
}
