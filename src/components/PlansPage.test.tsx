import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react'
import { PlansPage } from './PlansPage'
import { novasConfirmacoes } from '../hooks/useConfirmacaoAssinatura'
import type { Confirmacao } from '../hooks/useConfirmacaoAssinatura'

// Captura o aviso de "assinatura confirmada" que o servidor liberou (o teste dispara na mão).
let confirmar: ((c: Confirmacao) => void) | null = null
vi.mock('../hooks/useConfirmacaoAssinatura', async (original) => ({
  ...(await original<typeof import('../hooks/useConfirmacaoAssinatura')>()),
  useConfirmacaoAssinatura: (opts: { onConfirmada: (c: Confirmacao) => void }) => {
    confirmar = opts.onConfirmada
  },
}))
vi.mock('../hooks/useSubscription', () => ({
  useSubscription: () => ({ hasBillingCustomerData: true, saveBillingCustomerData: vi.fn() }),
}))
vi.mock('../hooks/useAddonCheckout', () => ({
  useAddonCheckout: () => ({
    subscribe: vi.fn(async () => ({ error: null, invoiceUrl: null })),
    subscribeCart: vi.fn(async () => ({ error: null, invoiceUrl: null })),
    busy: false,
  }),
}))
vi.mock('../hooks/useMyAddonSubscription', () => ({
  useMyAddonSubscription: () => ({ sub: null, busy: false, error: null, cancel: vi.fn() }),
}))

vi.mock('../hooks/useBillingPlans', () => ({
  useBillingPlans: () => ({ plans: [] }),
}))
// Tabelas de preço da nova cobrança (as mesmas da migration 20261231220000), servidas no lugar do banco.
const { TABELAS, invoke } = vi.hoisted(() => ({
  invoke: vi.fn(async () => ({ data: { invoiceUrl: null }, error: null })),
  TABELAS: {
  plan_prices: [
    { plan_family: 'basico', monthly_price_cents: 1490, valid_from: '2026-01-01T00:00:00-03:00', valid_to: null, active: true },
    { plan_family: 'premium', monthly_price_cents: 4990, valid_from: '2026-01-01T00:00:00-03:00', valid_to: '2027-01-01T00:00:00-03:00', active: true },
    { plan_family: 'premium', monthly_price_cents: 5990, valid_from: '2027-01-01T00:00:00-03:00', valid_to: null, active: true },
  ],
  plan_discounts: [
    { plan_family: 'basico', period_months: 6, payment_method: 'qualquer', percent: 16, active: true, is_placeholder: true },
    { plan_family: 'basico', period_months: 12, payment_method: 'qualquer', percent: 33, active: true, is_placeholder: true },
    { plan_family: 'premium', period_months: 6, payment_method: 'qualquer', percent: 20, active: true, is_placeholder: true },
    { plan_family: 'premium', period_months: 12, payment_method: 'qualquer', percent: 35, active: true, is_placeholder: true },
    { plan_family: 'avulso', period_months: 6, payment_method: 'qualquer', percent: 16, active: true, is_placeholder: true },
    { plan_family: 'avulso', period_months: 12, payment_method: 'qualquer', percent: 33, active: true, is_placeholder: true },
  ],
  addon_catalog: [
    { code: 'respiracao', name: 'Respiração', monthly_price_cents: 590, active: true },
    { code: 'playlist', name: 'Playlist', monthly_price_cents: 590, active: true },
  ],
  } as Record<string, unknown[]>,
}))
vi.mock('../lib/supabase', () => {
  const chain = (table: string) => {
    const result = { data: TABELAS[table] ?? [], error: null }
    const q: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'order', 'in', 'is', 'neq', 'limit']) q[m] = () => q
    q.maybeSingle = async () => ({ data: null, error: null })
    q.then = (ok: (v: unknown) => unknown) => Promise.resolve(result).then(ok)
    return q
  }
  return { supabase: { from: chain, functions: { invoke }, rpc: async () => ({ data: null, error: null }), channel: () => ({ on: () => ({ subscribe: () => ({}) }) }), removeChannel: () => undefined } }
})

describe('PlansPage', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
  })

  it('a membro abre o cartão do Círcula e vê a contratação (Básico, período e forma de pagamento)', async () => {
    render(<PlansPage communityId="c1" />)
    fireEvent.click(screen.getByRole('button', { name: /^Círcula, / }))
    expect(await screen.findByRole('button', { name: /^Assinar anual/ })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Básico/ })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: /Pix/ })).toBeInTheDocument()
  })

  it('a profissional vê a página sem poder assinar, com um aviso', () => {
    render(<PlansPage communityId="c1" viewOnly />)
    fireEvent.click(screen.getByRole('button', { name: /^Círcula, / }))
    expect(screen.getByText(/você não precisa assinar/i)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Planos e assinaturas' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Círcula Premium, / })).toBeInTheDocument()
    expect(screen.getByText(/Visão da profissional/)).toBeInTheDocument()
  })

  it('mostra todos os planos em cartões, incluindo os avulsos novos e o Premium', () => {
    render(<PlansPage communityId="c1" />)
    for (const name of ['Respiração', 'Playlist', 'Wellness', 'Círcula Premium']) {
      expect(screen.getByRole('button', { name: new RegExp(`^${name}, `) })).toBeInTheDocument()
    }
  })

  it('a dica do topo recomenda o plano anual com a economia real em reais', () => {
    render(<PlansPage communityId="c1" profileId="p1" />)
    const dica = screen.getByRole('complementary', { name: 'Dica de plano' })
    expect(dica).toHaveTextContent(/plano anual/)
    expect(dica).toHaveTextContent(/R\$\s*[\d.]+,\d{2}/)
  })

  it('o ciclo anual já vem escolhido, com a tag "Melhor escolha agora"; o mensal continua disponível', async () => {
    render(<PlansPage communityId="c1" profileId="p1" />)
    fireEvent.click(screen.getByRole('button', { name: /^Respiração, / }))
    const anual = await screen.findByRole('radio', { name: /Anual/ })
    expect(anual).toHaveAttribute('aria-checked', 'true')
    expect(anual).toHaveTextContent('Melhor escolha agora')
    expect(screen.getByRole('radio', { name: /Mensal/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Assinar anual/ })).toBeInTheDocument()
  })

  it('o robô fica dentro da assinatura e insiste no anual: no mensal mostra a economia e o mensal segue assinável', async () => {
    render(<PlansPage communityId="c1" profileId="p1" />)
    fireEvent.click(screen.getByRole('button', { name: /^Respiração, / }))
    expect(await screen.findByRole('note', { name: 'Dica da Livi' })).toHaveTextContent(/Ótima escolha/)
    fireEvent.click(screen.getByRole('radio', { name: /Mensal/ }))
    expect(screen.getByRole('note', { name: 'Dica da Livi' })).toHaveTextContent(/semestral.*economiza/)
    expect(screen.getByRole('button', { name: /^Assinar mensal/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Quero o semestral' }))
    expect(screen.getByRole('radio', { name: /Semestral/ })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('note', { name: 'Dica da Livi' })).toHaveTextContent(/anual.*maior economia/)
  })

  it('"Quero o anual" (oferecido no semestral) leva ao anual', async () => {
    render(<PlansPage communityId="c1" profileId="p1" />)
    fireEvent.click(screen.getByRole('button', { name: /^Respiração, / }))
    fireEvent.click(await screen.findByRole('radio', { name: /Mensal/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Quero o semestral' }))
    fireEvent.click(screen.getByRole('button', { name: 'Quero o anual' }))
    expect(screen.getByRole('radio', { name: /Anual/ })).toHaveAttribute('aria-checked', 'true')
  })

  it('se a pessoa recusa a oferta do plano acima, a Livi respeita e some', async () => {
    render(<PlansPage communityId="c1" profileId="p1" />)
    fireEvent.click(screen.getByRole('button', { name: /^Respiração, / }))
    fireEvent.click(await screen.findByRole('radio', { name: /Mensal/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Continuar no mensal' }))
    expect(screen.queryByRole('note', { name: 'Dica da Livi' })).toBeNull()
    expect(screen.getByRole('button', { name: /^Assinar mensal/ })).toBeInTheDocument()
  })

  it('NÃO comemora ao clicar em assinar: só quando o servidor confirma a assinatura', async () => {
    render(<PlansPage communityId="c1" profileId="p1" />)
    fireEvent.click(screen.getByRole('button', { name: /^Respiração, / }))
    fireEvent.click(await screen.findByRole('button', { name: /^Assinar anual/ }))
    expect(screen.queryByText(/Sua assinatura está ativa/)).not.toBeInTheDocument()
  })

  it('comemora UMA vez quando a assinatura é confirmada', () => {
    render(<PlansPage communityId="c1" profileId="p1" />)
    const c: Confirmacao = { chave: 'c1:pacote:respiracao', tipo: 'pacote', pacote: 'respiracao' }
    act(() => confirmar?.(c))
    expect(screen.getByText(/Obrigada! Sua assinatura está ativa/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(screen.queryByText(/Sua assinatura está ativa/)).not.toBeInTheDocument()
    act(() => confirmar?.(c)) // a mesma assinatura não comemora de novo
    expect(screen.queryByText(/Sua assinatura está ativa/)).not.toBeInTheDocument()
  })
})

describe('PlansPage · cesta de assinaturas', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
  })

  it('a cesta é o Básico com os avulsos marcados, numa cobrança só, com parcelas no cartão', async () => {
    render(<PlansPage communityId="c1" profileId="p1" />)
    fireEvent.click(screen.getByRole('button', { name: /Montar minha cesta/ }))
    fireEvent.click(await screen.findByRole('checkbox', { name: /Respiração/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Playlist/ }))
    expect(screen.getByText(/Adicionar conteúdos avulsos ao Básico \(2\)/)).toBeInTheDocument()
    expect(screen.getByText(/Uma compra parcelada em 12x/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Assinar anual/ })).not.toBeDisabled()
  })

  it('o anual já vem escolhido na cesta e o robô comenta a economia', async () => {
    render(<PlansPage communityId="c1" profileId="p1" />)
    fireEvent.click(screen.getByRole('button', { name: /Montar minha cesta/ }))
    expect(await screen.findByRole('radio', { name: /Anual/ })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('note', { name: 'Dica da Livi' })).toHaveTextContent(/Ótima escolha/)
  })
})

describe('novasConfirmacoes (o que conta como assinatura confirmada)', () => {
  const vazio = { pacotes: new Set<string>(), circulaAtiva: false }
  it('um pacote novo liberado pelo servidor conta', () => {
    expect(novasConfirmacoes(vazio, { pacotes: new Set(['premium']), circulaAtiva: false }, 'c1')).toEqual([
      { chave: 'c1:pacote:premium', tipo: 'pacote', pacote: 'premium' },
    ])
  })
  it('o que a pessoa já tinha não conta', () => {
    const antes = { pacotes: new Set(['respiracao']), circulaAtiva: true }
    expect(novasConfirmacoes(antes, antes, 'c1')).toEqual([])
  })
  it('a assinatura do Círcula passando a ativa conta', () => {
    expect(novasConfirmacoes(vazio, { pacotes: new Set(), circulaAtiva: true }, 'c1')).toEqual([{ chave: 'c1:circula', tipo: 'circula' }])
  })
})
