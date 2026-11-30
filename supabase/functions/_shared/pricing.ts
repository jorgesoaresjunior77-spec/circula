// =====================================================================================================
// Preço da assinatura do Círcula (30/11/2026). Função PURA: recebe as linhas das tabelas plan_prices,
// plan_discounts e addon_catalog e devolve o valor final. Usada pela função do servidor (que cobra) e pela
// tela de Planos (que mostra), para os dois nunca divergirem. Nenhum valor fica fixo aqui.
//
// Regra:
//   1. preço mensal do plano vigente na data (plan_prices: valid_from <= data < valid_to);
//   2. período de 6 ou 12 meses: mensal × meses, menos o desconto do período (plan_discounts, 'qualquer');
//   3. avulsos (só com o Básico): mensal de cada um × meses, menos o desconto do período da família 'avulso';
//   4. Pix ou boleto: desconto adicional sobre o total (plan_discounts da forma de pagamento);
//   5. cartão: mensal recorrente; 6 ou 12 meses parcelado em até 6x ou 12x sem juros (o total não muda).
// Arredondamento: cada parte em centavos inteiros (Math.round).
// =====================================================================================================

export type PlanFamily = 'basico' | 'premium'
export type PaymentMethod = 'pix' | 'boleto' | 'cartao'
export type PeriodMonths = 1 | 6 | 12

export interface PlanPriceRow {
  plan_family: PlanFamily
  monthly_price_cents: number
  valid_from: string
  valid_to: string | null
  active: boolean
}

export interface PlanDiscountRow {
  plan_family: PlanFamily | 'avulso'
  period_months: number
  payment_method: 'qualquer' | PaymentMethod
  percent: number | string
  valid_from?: string | null
  valid_to?: string | null
  active: boolean
  is_placeholder?: boolean
}

export interface AddonRow {
  code: string
  name: string
  monthly_price_cents: number
  active: boolean
}

export interface QuoteInput {
  plan: PlanFamily
  months: PeriodMonths
  method: PaymentMethod
  addons?: string[]
  at?: Date
}

export interface QuoteLine {
  kind: 'plano' | 'avulso'
  code: string
  name: string
  monthly_cents: number
  gross_cents: number // mensal × meses
  discount_percent: number
  total_cents: number // do período, já com o desconto do período
}

export interface Quote {
  plan: PlanFamily
  months: PeriodMonths
  method: PaymentMethod
  lines: QuoteLine[]
  subtotal_cents: number
  method_discount_percent: number
  method_discount_cents: number
  total_cents: number
  max_installments: number
  placeholder_discounts: boolean
}

export class PricingError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

const inWindow = (at: number, from?: string | null, to?: string | null) =>
  (!from || Date.parse(from) <= at) && (!to || at < Date.parse(to))

/** Preço mensal vigente do plano na data. */
export function monthlyPriceAt(rows: PlanPriceRow[], plan: PlanFamily, at: Date = new Date()): number {
  const t = at.getTime()
  const row = rows
    .filter((r) => r.active && r.plan_family === plan && inWindow(t, r.valid_from, r.valid_to))
    .sort((a, b) => Date.parse(b.valid_from) - Date.parse(a.valid_from))[0]
  if (!row) throw new PricingError('PRICE_NOT_SET', `Sem preço vigente para o plano ${plan}.`)
  return row.monthly_price_cents
}

function discountFor(
  rows: PlanDiscountRow[],
  family: PlanFamily | 'avulso',
  months: number,
  method: 'qualquer' | PaymentMethod,
  at: Date,
): { percent: number; placeholder: boolean } {
  const t = at.getTime()
  const row = rows.find(
    (r) => r.active && r.plan_family === family && Number(r.period_months) === months && r.payment_method === method && inWindow(t, r.valid_from, r.valid_to),
  )
  return { percent: row ? Number(row.percent) : 0, placeholder: !!row?.is_placeholder }
}

const pct = (cents: number, percent: number) => Math.round((cents * percent) / 100)

export function quote(
  data: { prices: PlanPriceRow[]; discounts: PlanDiscountRow[]; addons: AddonRow[] },
  input: QuoteInput,
): Quote {
  const at = input.at ?? new Date()
  const { plan, months, method } = input
  if (![1, 6, 12].includes(months)) throw new PricingError('INVALID_PERIOD', 'Período inválido.')
  if (!['pix', 'boleto', 'cartao'].includes(method)) throw new PricingError('INVALID_METHOD', 'Forma de pagamento inválida.')
  const codes = [...new Set(input.addons ?? [])]
  if (plan === 'premium' && codes.length > 0) {
    throw new PricingError('ADDONS_ONLY_BASIC', 'O Premium já inclui todos os conteúdos: os avulsos são só para o Básico.')
  }
  let placeholder = false
  const lines: QuoteLine[] = []

  const monthly = monthlyPriceAt(data.prices, plan, at)
  const pd = months > 1 ? discountFor(data.discounts, plan, months, 'qualquer', at) : { percent: 0, placeholder: false }
  placeholder ||= pd.placeholder
  const planGross = monthly * months
  lines.push({
    kind: 'plano',
    code: plan,
    name: plan === 'premium' ? 'Círcula Premium' : 'Círcula Básico',
    monthly_cents: monthly,
    gross_cents: planGross,
    discount_percent: pd.percent,
    total_cents: planGross - pct(planGross, pd.percent),
  })

  if (codes.length > 0) {
    const ad = months > 1 ? discountFor(data.discounts, 'avulso', months, 'qualquer', at) : { percent: 0, placeholder: false }
    placeholder ||= ad.placeholder
    for (const code of codes) {
      const row = data.addons.find((a) => a.code === code && a.active)
      if (!row) throw new PricingError('ADDON_NOT_FOUND', `Avulso indisponível: ${code}.`)
      const gross = row.monthly_price_cents * months
      lines.push({
        kind: 'avulso',
        code,
        name: row.name,
        monthly_cents: row.monthly_price_cents,
        gross_cents: gross,
        discount_percent: ad.percent,
        total_cents: gross - pct(gross, ad.percent),
      })
    }
  }

  const subtotal = lines.reduce((s, l) => s + l.total_cents, 0)
  const md = method === 'cartao' ? { percent: 0, placeholder: false } : discountFor(data.discounts, plan, months, method, at)
  placeholder ||= md.placeholder
  const methodDiscount = pct(subtotal, md.percent)
  return {
    plan,
    months,
    method,
    lines,
    subtotal_cents: subtotal,
    method_discount_percent: md.percent,
    method_discount_cents: methodDiscount,
    total_cents: subtotal - methodDiscount,
    // cartão: 6 ou 12 meses parcelado em até 6x ou 12x sem juros; mensal é recorrente (1 cobrança por mês)
    max_installments: method === 'cartao' ? months : 1,
    placeholder_discounts: placeholder,
  }
}

/** Parcelas válidas: cartão no semestral/anual, de 1 até o número de meses. Pix e boleto: sempre à vista. */
export function validInstallments(q: Quote, n: number): boolean {
  return Number.isInteger(n) && n >= 1 && n <= q.max_installments
}

/** Direito de arrependimento: até N dias (padrão 7) da contratação, reembolso integral. */
export function withinRegretWindow(contractedAt: string | Date, now: Date = new Date(), days = 7): boolean {
  const start = typeof contractedAt === 'string' ? Date.parse(contractedAt) : contractedAt.getTime()
  return now.getTime() - start <= days * 86_400_000
}

/** Fim do período pago a partir de uma data, em meses (para semestral/anual e mensal). */
export function addMonths(from: Date, months: number): Date {
  const d = new Date(from)
  d.setUTCMonth(d.getUTCMonth() + months)
  return d
}
