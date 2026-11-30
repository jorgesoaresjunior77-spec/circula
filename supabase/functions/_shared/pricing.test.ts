import { describe, expect, it } from 'vitest'
import { PricingError, addMonths, monthlyPriceAt, quote, validInstallments, withinRegretWindow } from './pricing.ts'
import type { AddonRow, PlanDiscountRow, PlanPriceRow } from './pricing.ts'

// Mesmos valores semeados na migration 20261231220000 (descontos = PLACEHOLDER).
const prices: PlanPriceRow[] = [
  { plan_family: 'basico', monthly_price_cents: 1490, valid_from: '2026-01-01T00:00:00-03:00', valid_to: null, active: true },
  { plan_family: 'premium', monthly_price_cents: 4990, valid_from: '2026-01-01T00:00:00-03:00', valid_to: '2027-01-01T00:00:00-03:00', active: true },
  { plan_family: 'premium', monthly_price_cents: 5990, valid_from: '2027-01-01T00:00:00-03:00', valid_to: null, active: true },
]
const d = (plan_family: PlanDiscountRow['plan_family'], period_months: number, payment_method: PlanDiscountRow['payment_method'], percent: number): PlanDiscountRow => ({
  plan_family,
  period_months,
  payment_method,
  percent,
  active: true,
  is_placeholder: true,
})
const discounts: PlanDiscountRow[] = [
  d('basico', 6, 'qualquer', 16), d('basico', 12, 'qualquer', 33),
  d('premium', 6, 'qualquer', 20), d('premium', 12, 'qualquer', 35),
  d('avulso', 6, 'qualquer', 16), d('avulso', 12, 'qualquer', 33),
  d('basico', 1, 'pix', 5), d('basico', 12, 'boleto', 3),
]
const addons: AddonRow[] = [
  { code: 'receitas', name: 'Receitas', monthly_price_cents: 790, active: true },
  { code: 'playlist', name: 'Playlist', monthly_price_cents: 590, active: true },
  { code: 'velho', name: 'Desativado', monthly_price_cents: 500, active: false },
]
const data = { prices, discounts, addons }
const DEZ = new Date('2026-12-15T12:00:00-03:00')

describe('preço da assinatura (tabelas do banco)', () => {
  it('Básico mensal no cartão: R$ 14,90', () => {
    const q = quote(data, { plan: 'basico', months: 1, method: 'cartao', at: DEZ })
    expect(q.total_cents).toBe(1490)
    expect(q.max_installments).toBe(1)
  })

  it('desconto do semestral e do anual (sobre mensal × meses)', () => {
    expect(quote(data, { plan: 'basico', months: 6, method: 'cartao', at: DEZ }).total_cents).toBe(8940 - Math.round(8940 * 0.16))
    expect(quote(data, { plan: 'basico', months: 12, method: 'cartao', at: DEZ }).total_cents).toBe(17880 - Math.round(17880 * 0.33))
    expect(quote(data, { plan: 'premium', months: 12, method: 'cartao', at: DEZ }).total_cents).toBe(59880 - Math.round(59880 * 0.35))
  })

  it('Premium muda de R$ 49,90 para R$ 59,90 em 01/01/2027 (horário de Brasília)', () => {
    expect(monthlyPriceAt(prices, 'premium', new Date('2026-12-31T23:59:59-03:00'))).toBe(4990)
    expect(monthlyPriceAt(prices, 'premium', new Date('2027-01-01T00:00:00-03:00'))).toBe(5990)
  })

  it('desconto adicional de Pix e de boleto (configurável)', () => {
    const pix = quote(data, { plan: 'basico', months: 1, method: 'pix', at: DEZ })
    expect(pix.method_discount_percent).toBe(5)
    expect(pix.total_cents).toBe(1490 - Math.round(1490 * 0.05))
    const boleto = quote(data, { plan: 'basico', months: 12, method: 'boleto', at: DEZ })
    expect(boleto.total_cents).toBe(boleto.subtotal_cents - Math.round(boleto.subtotal_cents * 0.03))
    expect(pix.max_installments).toBe(1) // Pix e boleto: sempre à vista
  })

  it('soma os avulsos ao Básico, com o desconto do período', () => {
    const q = quote(data, { plan: 'basico', months: 6, method: 'cartao', addons: ['receitas', 'playlist'], at: DEZ })
    const plano = 8940 - Math.round(8940 * 0.16)
    const rec = 4740 - Math.round(4740 * 0.16)
    const pl = 3540 - Math.round(3540 * 0.16)
    expect(q.total_cents).toBe(plano + rec + pl)
    expect(q.lines).toHaveLength(3)
  })

  it('não cobra o mesmo avulso duas vezes e recusa avulso desativado', () => {
    const q = quote(data, { plan: 'basico', months: 1, method: 'cartao', addons: ['receitas', 'receitas'], at: DEZ })
    expect(q.lines).toHaveLength(2)
    expect(() => quote(data, { plan: 'basico', months: 1, method: 'cartao', addons: ['velho'], at: DEZ })).toThrow(PricingError)
  })

  it('avulsos só com o Básico', () => {
    expect(() => quote(data, { plan: 'premium', months: 1, method: 'cartao', addons: ['receitas'], at: DEZ })).toThrow(/Básico/)
  })

  it('parcelas: semestral até 6x e anual até 12x no cartão', () => {
    const s = quote(data, { plan: 'premium', months: 6, method: 'cartao', at: DEZ })
    expect(validInstallments(s, 6)).toBe(true)
    expect(validInstallments(s, 7)).toBe(false)
    const a = quote(data, { plan: 'premium', months: 12, method: 'cartao', at: DEZ })
    expect(validInstallments(a, 12)).toBe(true)
  })

  it('marca quando os descontos ainda são PLACEHOLDER', () => {
    expect(quote(data, { plan: 'basico', months: 6, method: 'cartao', at: DEZ }).placeholder_discounts).toBe(true)
  })
})

describe('arrependimento e período', () => {
  it('7 dias de arrependimento a partir da contratação', () => {
    const c = new Date('2026-12-01T10:00:00Z')
    expect(withinRegretWindow(c, new Date('2026-12-08T09:59:00Z'))).toBe(true)
    expect(withinRegretWindow(c, new Date('2026-12-08T10:01:00Z'))).toBe(false)
  })
  it('fim do período pago em meses', () => {
    expect(addMonths(new Date('2026-12-01T00:00:00Z'), 12).toISOString().slice(0, 10)).toBe('2027-12-01')
  })
})
