// Simulação de financiamento de carro pela Tabela Price (parcelas iguais), a conta que bancos e
// financeiras usam. Feita no próprio aparelho: nada é enviado para fora.

export interface Simulacao {
  financiadoCentavos: number
  parcelaCentavos: number
  totalPagoCentavos: number
  jurosCentavos: number
}

/** taxaMensal em % (ex.: 1.49 = 1,49% ao mês). */
export function simularPrice(totalCentavos: number, entradaCentavos: number, parcelas: number, taxaMensal: number): Simulacao | null {
  const financiado = totalCentavos - entradaCentavos
  if (!Number.isFinite(financiado) || financiado <= 0 || !Number.isInteger(parcelas) || parcelas < 1 || parcelas > 120) return null
  if (!Number.isFinite(taxaMensal) || taxaMensal < 0 || taxaMensal > 20) return null
  const i = taxaMensal / 100
  const parcela = i === 0 ? financiado / parcelas : (financiado * i) / (1 - Math.pow(1 + i, -parcelas))
  const parcelaCentavos = Math.round(parcela)
  const totalPago = parcelaCentavos * parcelas
  return {
    financiadoCentavos: financiado,
    parcelaCentavos,
    totalPagoCentavos: totalPago,
    jurosCentavos: totalPago - financiado,
  }
}

/** Taxa ao ano equivalente a uma taxa ao mês (juros compostos), em %. */
export function taxaAnual(taxaMensal: number): number {
  return (Math.pow(1 + taxaMensal / 100, 12) - 1) * 100
}

/** "45.900,00" / "45900" / "R$ 45.900" -> centavos. */
export function reaisParaCentavos(texto: string): number | null {
  const limpo = texto.replace(/[^0-9,.]/g, '')
  if (!limpo) return null
  // vírgula é o decimal; pontos são de milhar
  const normal = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo.replace(/\.(?=\d{3}(\D|$))/g, '')
  const n = Number(normal)
  return Number.isFinite(n) ? Math.round(n * 100) : null
}
