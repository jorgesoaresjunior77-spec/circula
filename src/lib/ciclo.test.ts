import { describe, expect, it } from 'vitest'
import { ciclosCompletos, faseDoDia, fraseCentral, mensagemDoCiclo, resumir } from './ciclo'

const p = (id: string, start_on: string, end_on: string | null = null) => ({ id, start_on, end_on })

describe('Tabelinha — contas do ciclo', () => {
  it('sem nada anotado pede para anotar e usa 28 dias', () => {
    const r = resumir([], '2026-12-02')
    expect(r.ciclo).toBe(28)
    expect(r.inicio).toBeNull()
    expect(fraseCentral(r).linha2).toBe('menstruação')
  })

  it('aprende o ciclo pela média e prevê a próxima', () => {
    const lista = [p('a', '2026-09-01', '2026-09-05'), p('b', '2026-09-31'.replace('09-31', '10-01'), '2026-10-05'), p('c', '2026-10-31', '2026-11-04')]
    expect(ciclosCompletos(lista)).toEqual([30, 30])
    const r = resumir(lista, '2026-11-14')
    expect(r.ciclo).toBe(30)
    expect(r.duracao).toBe(5)
    expect(r.diaDoCiclo).toBe(15)
    expect(r.proxima).toBe('2026-11-30')
    expect(r.diasParaProxima).toBe(16)
    expect(r.ovulacao).toBe('2026-11-16')
    expect(fraseCentral(r)).toEqual({ linha1: 'Menstruação em', linha2: '16 dias' })
  })

  it('mostra atraso quando passa da data prevista', () => {
    const r = resumir([p('a', '2026-10-01', '2026-10-05')], '2026-11-01')
    expect(r.diasParaProxima).toBe(-3)
    expect(fraseCentral(r)).toEqual({ linha1: 'Atrasada há', linha2: '3 dias' })
  })

  it('menstruação em andamento (sem fim) conta como menstruada', () => {
    const r = resumir([p('a', '2026-12-01')], '2026-12-02')
    expect(r.menstruadaAgora).toBe(true)
    expect(r.fase).toBe('menstruacao')
    expect(fraseCentral(r).linha2).toBe('2º dia')
  })

  it('fases ao longo de um ciclo de 28 dias', () => {
    expect(faseDoDia(1, 28, 5)).toBe('menstruacao')
    expect(faseDoDia(8, 28, 5)).toBe('folicular')
    expect(faseDoDia(14, 28, 5)).toBe('ovulacao')
    expect(faseDoDia(20, 28, 5)).toBe('lutea')
  })

  it('mensagem do fim do ciclo usa o que ela anotou', () => {
    const m = mensagemDoCiclo(
      [
        { day: '2026-11-01', flow: 'medio', symptoms: ['Cólica'], mood: 'Bem' },
        { day: '2026-11-02', flow: 'leve', symptoms: ['Cólica', 'Cansaço'], mood: 'Feliz' },
      ],
      29,
      28,
    )
    expect(m.linhas.join(' ')).toMatch(/anotou 2 dias/)
    expect(m.linhas.join(' ')).toContain('cólica (2 dias)')
    expect(m.linhas.join(' ')).toMatch(/humor esteve leve/)
    expect(m.linhas.join(' ')).toMatch(/durou 29 dias, perto da sua média de 28/)
  })

  it('sem anotações, a mensagem é gentil', () => {
    expect(mensagemDoCiclo([], 40, 28).linhas.join(' ')).toMatch(/tudo bem/)
  })
})
