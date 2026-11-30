// Leitura das tabelas de preço (plan_prices, plan_discounts, addon_catalog) e cliente do Asaas,
// compartilhados pelas funções da nova cobrança (30/11/2026).
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { asaasFetch } from './asaas.ts'
import type { AddonRow, PlanDiscountRow, PlanPriceRow } from './pricing.ts'

export async function loadPricing(admin: SupabaseClient): Promise<{ prices: PlanPriceRow[]; discounts: PlanDiscountRow[]; addons: AddonRow[] }> {
  const [p, d, a] = await Promise.all([
    admin.from('plan_prices').select('plan_family, monthly_price_cents, valid_from, valid_to, active'),
    admin.from('plan_discounts').select('plan_family, period_months, payment_method, percent, valid_from, valid_to, active, is_placeholder'),
    admin.from('addon_catalog').select('code, name, monthly_price_cents, active'),
  ])
  if (p.error || d.error || a.error) throw new Error('Não foi possível ler a tabela de preços.')
  return { prices: (p.data ?? []) as PlanPriceRow[], discounts: (d.data ?? []) as PlanDiscountRow[], addons: (a.data ?? []) as AddonRow[] }
}

/** Cliente do Asaas da pessoa: reaproveita o que já existe (asaas_customers); senão cria um. */
export async function getOrCreateAsaasCustomer(admin: SupabaseClient, profileId: string, documentNumber: string): Promise<string> {
  const { data: mapped } = await admin.from('asaas_customers').select('asaas_customer_id').eq('profile_id', profileId).maybeSingle()
  if (mapped?.asaas_customer_id) return mapped.asaas_customer_id as string
  const { data: profile } = await admin.from('profiles').select('full_name').eq('id', profileId).maybeSingle()
  const { data: authUser } = await admin.auth.admin.getUserById(profileId)
  const customer = await asaasFetch('/customers', {
    method: 'POST',
    body: JSON.stringify({
      name: profile?.full_name ?? 'Participante Círcula',
      cpfCnpj: documentNumber,
      email: authUser.user?.email,
      externalReference: profileId,
    }),
  })
  const id = customer.id as string
  await admin.from('asaas_customers').upsert({ profile_id: profileId, asaas_customer_id: id }, { onConflict: 'profile_id' })
  return id
}

/** Data de hoje em Brasília (AAAA-MM-DD), para o vencimento das cobranças. */
export function todayBrasilia(plusDays = 0): string {
  const d = new Date(Date.now() - 3 * 3600_000 + plusDays * 86_400_000)
  return d.toISOString().slice(0, 10)
}

export const CHECKOUT_REF_PREFIX = 'checkout:'
