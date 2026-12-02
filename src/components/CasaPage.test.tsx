import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { CASA_BASE, SERVICOS_CASA, TEMAS_CASA, buscarNaCasa } from '../lib/casaConhecimento'
import { CasaPage } from './CasaPage'
import { HomeMenuWheel } from './HomeMenuWheel'

afterEach(() => cleanup())

vi.mock('../lib/supabase', () => {
  const q: Record<string, unknown> = {}
  for (const k of ['select', 'in', 'eq']) q[k] = () => q
  q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok)
  return { supabase: { from: () => q, storage: { from: () => ({ createSignedUrl: () => Promise.resolve({ data: null }) }) } } }
})

describe('Minha Casa — base de dúvidas', () => {
  it('tem mais de 100 dúvidas, todas com assunto conhecido, id único e passos', () => {
    expect(CASA_BASE.length).toBeGreaterThan(100)
    expect(new Set(CASA_BASE.map((t) => t.id)).size).toBe(CASA_BASE.length)
    for (const t of CASA_BASE) {
      expect(TEMAS_CASA as readonly string[]).toContain(t.tema)
      expect(t.passos.length).toBeGreaterThan(0)
    }
  })

  it('gás e choque sempre mandam chamar ajuda', () => {
    const gas = buscarNaCasa('senti cheiro de gás')[0]
    expect(gas.id).toBe('cheiro-gas')
    expect(gas.profissional).toBe('sim')
    expect(gas.passos.join(' ')).toMatch(/193/)
    expect(buscarNaCasa('levou choque')[0].profissional).toBe('sim')
  })

  it('acha pela palavra, sem acento', () => {
    expect(buscarNaCasa('disjuntor caindo')[0].id).toBe('disjuntor-desarma')
    expect(buscarNaCasa('parede com mofo')[0].id).toBe('mofo-parede')
  })

  it('cada serviço citado é uma categoria conhecida de Na minha cidade ou da lista da casa', () => {
    const extras = new Set(['Cuidadora de idosos'])
    for (const t of CASA_BASE) for (const s of t.servicos ?? []) expect((SERVICOS_CASA as readonly string[]).includes(s) || extras.has(s)).toBe(true)
  })
})

describe('Minha Casa — tela', () => {
  it('abre nos assuntos e procura uma dúvida', () => {
    render(<CasaPage onOpenCity={() => {}} />)
    expect(screen.getByRole('heading', { name: /Minha Casa/ })).toBeInTheDocument()
    expect(screen.getByText('Água e vazamentos')).toBeInTheDocument()
    fireEvent.change(screen.getByRole('textbox', { name: /Pesquisar nas dúvidas/ }), { target: { value: 'torneira pingando' } })
    expect(screen.getByText(/A torneira não para de pingar/)).toBeInTheDocument()
  })
})

describe('Menu do Início', () => {
  const carro = { ativo: true, titulo: 'Carro em Dia', subtitulo: '', icone: 'carro', ordem: 0, teaser: '', tempo_resposta: '', lembrete_dias: 3, imagem: null, imagem_alt: null }
  it('Minha Casa fica logo acima do Carro em Dia, no formato de Dicas de leitura, sem mudar os outros cards', () => {
    const { container } = render(<HomeMenuWheel onNavigate={() => {}} carro={carro} />)
    const itens = [...container.querySelectorAll('.wheel-item')]
    expect(itens[0].className).toContain('wheel-item--casa')
    expect(itens[1].className).toContain('wheel-item--carro')
    expect(itens[0].className).toContain('wheel-item--cheio')
    expect(itens[0].className).toContain('wheel-item--foto-dir')
    expect(itens[1].className).toContain('wheel-item--borda')
    expect(itens[2].className).toContain('wheel-item--cheio')
  })
})
