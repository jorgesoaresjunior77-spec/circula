import { describe, expect, it } from 'vitest'
import { dateTextToIso, isoToDateText, maskDateText } from './dateText'

describe('data digitada (dd/mm/aaaa)', () => {
  it('coloca as barras enquanto digita', () => {
    expect(maskDateText('0')).toBe('0')
    expect(maskDateText('0102')).toBe('01/02')
    expect(maskDateText('01021990')).toBe('01/02/1990')
    expect(maskDateText('01/02/19901')).toBe('01/02/1990')
  })
  it('converte para o formato do banco e recusa datas que não existem ou no futuro', () => {
    const hoje = new Date('2026-11-30T12:00:00Z')
    expect(dateTextToIso('15/08/1985', hoje)).toBe('1985-08-15')
    expect(dateTextToIso('31/02/1990', hoje)).toBeNull()
    expect(dateTextToIso('01/01/2030', hoje)).toBeNull()
    expect(dateTextToIso('1/1/1990', hoje)).toBeNull()
  })
  it('mostra a data salva no formato brasileiro', () => {
    expect(isoToDateText('1985-08-15')).toBe('15/08/1985')
    expect(isoToDateText(null)).toBe('')
  })
})
