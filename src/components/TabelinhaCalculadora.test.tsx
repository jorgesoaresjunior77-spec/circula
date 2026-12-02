import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

afterEach(() => cleanup())
import { TabelinhaPage } from './TabelinhaPage'
import { CalculadoraAlimentosPage } from './CalculadoraAlimentosPage'

function query(data: unknown) {
  const q: Record<string, unknown> = {}
  const done = Promise.resolve({ data, error: null })
  for (const k of ['select', 'eq', 'order', 'limit', 'insert', 'update', 'upsert', 'delete']) q[k] = () => q
  q.maybeSingle = () => Promise.resolve({ data: null, error: null })
  q.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => done.then(ok, bad)
  return q
}

vi.mock('../lib/supabase', () => ({
  supabase: {
    from: () => query([]),
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'u1' } } }) },
  },
}))

describe('Tabelinha de Menstruação', () => {
  it('abre em português, pedindo para anotar a menstruação', async () => {
    render(<TabelinhaPage />)
    expect(await screen.findByText('Tabelinha de Menstruação')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Registrar menstruação' })).toBeInTheDocument()
    expect(screen.getByText('Como você está hoje?')).toBeInTheDocument()
    expect(screen.getByText('O que é cada fase')).toBeInTheDocument()
    expect(screen.getByText('Lútea')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Salvar o meu dia' })).toBeInTheDocument()
    expect(screen.getByText(/não servem como método para evitar gravidez/)).toBeInTheDocument()
  })
})

describe('Calculadora de Alimentos', () => {
  it('busca um alimento e mostra a ficha com o campeão', async () => {
    render(<CalculadoraAlimentosPage />)
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar alimento' }), { target: { value: 'acerola crua' } })
    fireEvent.click(await screen.findByRole('button', { name: /Acerola, crua/ }))
    expect(screen.getByText(/Campeão em Vitamina C/)).toBeInTheDocument()
    expect(screen.getByText(/Fonte: TACO/)).toBeInTheDocument()
  })

  it('Meu dia mostra as refeições', async () => {
    render(<CalculadoraAlimentosPage />)
    fireEvent.click(screen.getByRole('tab', { name: 'Meu dia' }))
    expect(await screen.findByText(/Café da manhã/)).toBeInTheDocument()
    expect(screen.getByText(/Jantar/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Calcular meu dia' })).toBeDisabled()
  })
})
