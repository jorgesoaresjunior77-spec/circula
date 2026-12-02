import { describe, expect, it } from 'vitest'
import taco from '../data/taco.json'
import { buscar, campeao, elogios, gastoEstimado, lerTaco, observacoes, situacao } from './alimentos'
import type { TacoArquivo } from './alimentos'

const LISTA = lerTaco(taco as unknown as TacoArquivo)

describe('Calculadora de Alimentos', () => {
  it('lê a TACO inteira', () => {
    expect(LISTA.length).toBeGreaterThan(590)
    const banana = LISTA.find((a) => a.nome === 'Banana, prata, crua')
    expect(banana?.kcal).toBe(98)
  })

  it('busca sem ligar para acento e com várias palavras', () => {
    expect(buscar(LISTA, 'feijao carioca').some((a) => a.nome.startsWith('Feijão, carioca'))).toBe(true)
    expect(buscar(LISTA, 'xyzw')).toEqual([])
  })

  it('aponta em que o alimento é campeão', () => {
    const acerola = buscar(LISTA, 'acerola crua')[0]
    expect(campeao(LISTA, acerola)?.nutriente).toBe('vitaminC')
  })

  it('comenta com respeito alimentos que pedem moderação', () => {
    const refri = buscar(LISTA, 'refrigerante cola')[0]
    expect(observacoes(refri).join(' ')).toMatch(/açúcar/)
    const couve = buscar(LISTA, 'couve manteiga crua')[0]
    expect(observacoes(couve)).toEqual([])
  })

  it('estima o gasto do dia e classifica sem exagero', () => {
    expect(gastoEstimado(65, 162, 45, 'pouca')).toBe(Math.round((650 + 1012.5 - 225 - 161) * 1.2))
    expect(situacao(1500, 1600)).toBe('equilibrado')
    expect(situacao(900, 1600)).toBe('bem-abaixo')
    expect(situacao(2300, 1600)).toBe('bem-acima')
  })

  it('elogia o dia colorido', () => {
    const ids = ['Banana, prata, crua', 'Couve, manteiga, crua', 'Laranja, pêra, crua'].map((n) => LISTA.find((a) => a.nome === n))
    const itens = ids.filter(Boolean).map((a) => ({ food_id: a!.id, food_name: a!.nome, grams: 100, kcal: 50, protein: 1, carbs: 10, fat: 0, fiber: 2 }))
    expect(elogios(itens, LISTA).join(' ')).toMatch(/colorido/)
  })
})
