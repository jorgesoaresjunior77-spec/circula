import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeSupabase } from './fakeSupabase.ts'

// Os módulos do servidor leem variáveis do Deno ao carregar e importam o supabase-js só como tipo.
vi.mock('npm:@supabase/supabase-js@2', () => ({}))
;(globalThis as unknown as { Deno: unknown }).Deno = { env: { get: () => '' } }

const { handleCheckoutEvent, redactPayload } = await import('./checkoutWebhook.ts')

const SUB = 'sub-1'
const PERFIL = 'perfil-1'
const COMUNIDADE = 'com-1'

function cenario(checkout: Record<string, unknown>, sub: Record<string, unknown> = {}) {
  return createFakeSupabase({
    subscriptions: [{ id: SUB, profile_id: PERFIL, community_id: COMUNIDADE, subject: 'community', status: 'trial', plan_family: null, current_period_end: null, ...sub }],
    subscription_checkouts: [
      {
        id: 'chk-1',
        profile_id: PERFIL,
        community_id: COMUNIDADE,
        subscription_id: SUB,
        kind: 'nova',
        status: 'aberto',
        addon_codes: [],
        breakdown: { lines: [] },
        installment_count: 1,
        ...checkout,
      },
    ],
  })
}

const pagamento = (over: Record<string, unknown> = {}) => ({
  id: 'pay-1',
  status: 'CONFIRMED',
  value: 25,
  netValue: 24,
  dueDate: '2026-12-01',
  billingType: 'CREDIT_CARD',
  externalReference: 'checkout:chk-1',
  customer: 'cus-1',
  ...over,
})

describe('nova cobrança: avisos do Asaas', () => {
  beforeEach(() => vi.useRealTimers())

  it('pagamento confirmado do semestral parcelado: ativa o plano por 6 meses, libera o Premium e guarda o token só na tabela dele', async () => {
    const f = cenario({ plan_family: 'premium', period_months: 6, payment_method: 'cartao', installment_count: 6, total_cents: 15000, asaas_installment_id: 'ins-1' })
    const tratado = await handleCheckoutEvent(
      f.client as never,
      'PAYMENT_CONFIRMED',
      pagamento({ installment: 'ins-1', installmentNumber: 1, creditCard: { creditCardNumber: '2220', creditCardBrand: 'VISA', creditCardToken: 'tok-1' } }) as never,
    )
    expect(tratado).toBe(true)
    const db = f.db()
    const sub = db.subscriptions[0]
    expect(sub.status).toBe('active')
    expect(sub.plan_family).toBe('premium')
    expect(sub.period_months).toBe(6)
    expect(sub.installment_count).toBe(6)
    const meses = (Date.parse(sub.current_period_end) - Date.parse(sub.current_period_start)) / 86_400_000
    expect(meses).toBeGreaterThan(180)
    expect(meses).toBeLessThan(185)
    expect(db.subscription_checkouts[0].status).toBe('pago')
    expect(db.member_package_access.some((a: Record<string, unknown>) => a.package === 'premium')).toBe(true)
    expect(db.billing_card_tokens[0]).toMatchObject({ token: 'tok-1', last4: '2220', brand: 'VISA' })
    expect(sub.card_token_id).toBe(db.billing_card_tokens[0].id)
    expect(db.payment_charges[0]).toMatchObject({ asaas_payment_id: 'pay-1', amount_cents: 2500, asaas_fee_cents: 100, installment_number: 1 })
  })

  it('as outras parcelas confirmadas não aplicam o plano de novo (só registram a cobrança)', async () => {
    const f = cenario({ plan_family: 'basico', period_months: 6, payment_method: 'cartao', installment_count: 6, total_cents: 15000, asaas_installment_id: 'ins-1' })
    await handleCheckoutEvent(f.client as never, 'PAYMENT_CONFIRMED', pagamento({ installment: 'ins-1', installmentNumber: 1 }) as never)
    const fim1 = f.db().subscriptions[0].current_period_end
    await handleCheckoutEvent(f.client as never, 'PAYMENT_CONFIRMED', pagamento({ id: 'pay-2', installment: 'ins-1', installmentNumber: 2, externalReference: null }) as never)
    expect(f.db().subscriptions[0].current_period_end).toBe(fim1)
    expect(f.db().payment_charges).toHaveLength(2)
    expect(f.db().notifications).toHaveLength(1) // um aviso de "pagamento confirmado", não dois
  })

  it('o mesmo aviso entregue duas vezes não muda nada na segunda vez', async () => {
    const f = cenario({ plan_family: 'basico', period_months: 1, payment_method: 'pix', total_cents: 1490 })
    await handleCheckoutEvent(f.client as never, 'PAYMENT_RECEIVED', pagamento({ billingType: 'PIX', value: 14.9 }) as never)
    const antes = JSON.stringify(f.db().subscriptions)
    await handleCheckoutEvent(f.client as never, 'PAYMENT_RECEIVED', pagamento({ billingType: 'PIX', value: 14.9 }) as never)
    expect(JSON.stringify(f.db().subscriptions)).toBe(antes)
    expect(f.db().payment_charges).toHaveLength(1)
  })

  it('Básico com avulsos: guarda os itens e libera só os avulsos contratados', async () => {
    const f = cenario({
      plan_family: 'basico',
      period_months: 12,
      payment_method: 'boleto',
      total_cents: 30000,
      addon_codes: ['respiracao', 'playlist'],
      breakdown: { lines: [{ code: 'respiracao', total_cents: 4740 }, { code: 'playlist', total_cents: 4740 }] },
    })
    await handleCheckoutEvent(f.client as never, 'PAYMENT_RECEIVED', pagamento({ billingType: 'BOLETO', value: 300 }) as never)
    const db = f.db()
    expect(db.subscription_items.map((i: Record<string, unknown>) => i.addon_code).sort()).toEqual(['playlist', 'respiracao'])
    const pacotes = db.member_package_access.map((a: Record<string, unknown>) => a.package)
    expect(pacotes).toContain('respiracao')
    expect(pacotes).toContain('playlist')
    expect(pacotes).not.toContain('premium')
  })

  it('cartão mensal: cada mensalidade paga estende o acesso em um mês', async () => {
    const f = cenario({ status: 'pago', plan_family: 'basico', period_months: 1, payment_method: 'cartao', total_cents: 1490, asaas_subscription_id: 'asub-1' }, {
      status: 'active',
      plan_family: 'basico',
      current_period_end: '2027-01-01T00:00:00.000Z',
    })
    await handleCheckoutEvent(f.client as never, 'PAYMENT_CONFIRMED', pagamento({ subscription: 'asub-1', dueDate: '2027-01-01', value: 14.9, externalReference: null }) as never)
    expect(f.db().subscriptions[0].current_period_end.slice(0, 10)).toBe('2027-02-01')
  })

  it('atraso: contratação em aberto expira; plano ativo vai para "em atraso"', async () => {
    const aberto = cenario({ plan_family: 'basico', period_months: 1, payment_method: 'boleto', total_cents: 1490 })
    await handleCheckoutEvent(aberto.client as never, 'PAYMENT_OVERDUE', pagamento({ billingType: 'BOLETO' }) as never)
    expect(aberto.db().subscription_checkouts[0].status).toBe('expirado')
    const ativo = cenario({ status: 'pago', plan_family: 'basico', period_months: 1, payment_method: 'cartao', total_cents: 1490, asaas_subscription_id: 'asub-1' }, { status: 'active', plan_family: 'basico' })
    await handleCheckoutEvent(ativo.client as never, 'PAYMENT_OVERDUE', pagamento({ subscription: 'asub-1', externalReference: null }) as never)
    expect(ativo.db().subscriptions[0].status).toBe('past_due')
  })

  it('estorno integral: encerra o plano, tira o acesso e marca o reembolso como feito, sem apagar o histórico', async () => {
    const f = cenario({ plan_family: 'premium', period_months: 12, payment_method: 'pix', total_cents: 38922 })
    await handleCheckoutEvent(f.client as never, 'PAYMENT_RECEIVED', pagamento({ billingType: 'PIX', value: 389.22 }) as never)
    f.db().refund_requests = [{ id: 'r-1', subscription_id: SUB, status: 'solicitado' }]
    await handleCheckoutEvent(f.client as never, 'PAYMENT_REFUNDED', pagamento({ billingType: 'PIX', value: 389.22, status: 'REFUNDED' }) as never)
    const db = f.db()
    expect(db.subscriptions[0].status).toBe('canceled')
    expect(db.subscriptions[0].auto_renew).toBe(false)
    expect((db.member_package_access ?? []).some((a: Record<string, unknown>) => a.package === 'premium')).toBe(false)
    expect(db.refund_requests[0].status).toBe('reembolsado')
    expect(db.payment_charges).toHaveLength(1) // a cobrança continua no histórico
    expect(db.payment_charges[0].refunded_at).toBeTruthy()
  })

  it('chargeback: suspende o acesso e registra o motivo', async () => {
    const f = cenario({ plan_family: 'basico', period_months: 6, payment_method: 'cartao', installment_count: 6, total_cents: 7500, asaas_installment_id: 'ins-9' })
    await handleCheckoutEvent(f.client as never, 'PAYMENT_CONFIRMED', pagamento({ installment: 'ins-9' }) as never)
    await handleCheckoutEvent(f.client as never, 'PAYMENT_CHARGEBACK_REQUESTED', pagamento({ installment: 'ins-9', status: 'CHARGEBACK_REQUESTED' }) as never)
    const db = f.db()
    expect(db.subscriptions[0].status).toBe('chargeback')
    expect(db.payment_charge_events.some((e: Record<string, unknown>) => e.reason === 'chargeback')).toBe(true)
    expect(db.subscription_status_history.at(-1)).toMatchObject({ new_status: 'chargeback' })
  })

  it('aviso de outra cobrança (fora da nova) segue para o fluxo antigo', async () => {
    const f = createFakeSupabase({})
    expect(await handleCheckoutEvent(f.client as never, 'PAYMENT_CONFIRMED', pagamento({ externalReference: 'addon:x' }) as never)).toBe(false)
  })
})

describe('aviso do Asaas guardado sem o token do cartão', () => {
  it('troca o creditCardToken por um marcador e não mexe no resto', () => {
    const payload = {
      id: 'evt_1',
      event: 'PAYMENT_CONFIRMED',
      payment: { id: 'pay_1', value: 25, creditCard: { creditCardNumber: '2220', creditCardBrand: 'VISA', creditCardToken: 'tok-secreto' } },
    }
    const out = redactPayload(payload)
    expect(JSON.stringify(out)).not.toContain('tok-secreto')
    expect(out.payment.creditCard.creditCardBrand).toBe('VISA')
    expect(payload.payment.creditCard.creditCardToken).toBe('tok-secreto')
  })
})
