import { describe, expect, it } from 'vitest'
import { reaisParaCentavos, simularPrice, taxaAnual } from './financiamento'

describe('financiamento (Tabela Price)', () => {
  it('calcula a parcela como os bancos', () => {
    // 60.000 financiados em 48x a 1,49% a.m. -> R$ 1.758,74 (fórmula Price)
    const s = simularPrice(8_500_000, 2_500_000, 48, 1.49)!
    expect(s.financiadoCentavos).toBe(6_000_000)
    expect(s.parcelaCentavos).toBe(175874)
    expect(s.totalPagoCentavos).toBe(175874 * 48)
    expect(s.jurosCentavos).toBe(175874 * 48 - 6_000_000)
  })
  it('sem juros divide igual; entrada maior que o carro não simula', () => {
    expect(simularPrice(1_200_000, 0, 12, 0)!.parcelaCentavos).toBe(100_000)
    expect(simularPrice(1_000_000, 1_000_000, 12, 1)).toBeNull()
  })
  it('lê valores em reais e converte a taxa', () => {
    expect(reaisParaCentavos('85.000,00')).toBe(8_500_000)
    expect(reaisParaCentavos('R$ 45900')).toBe(4_590_000)
    expect(reaisParaCentavos('1.250,5')).toBe(125_050)
    expect(taxaAnual(1).toFixed(2)).toBe('12.68')
  })
})
