import { describe, expect, it } from 'vitest'
import { campoParaCentavos, centavosParaCampo, maskReais } from './moneyMask'

describe('campo de dinheiro em reais (1.234,56)', () => {
  it('formata enquanto digita', () => {
    expect(maskReais('')).toBe('')
    expect(maskReais('5')).toBe('0,05')
    expect(maskReais('1490')).toBe('14,90')
    expect(maskReais('123456')).toBe('1.234,56')
    expect(maskReais('8500000')).toBe('85.000,00')
    expect(maskReais('R$ 1.234,567')).toBe('12.345,67')
  })
  it('converte de e para centavos', () => {
    expect(campoParaCentavos('1.234,56')).toBe(123456)
    expect(campoParaCentavos('')).toBeNull()
    expect(centavosParaCampo(5990)).toBe('59,90')
    expect(centavosParaCampo(null)).toBe('')
  })
})
