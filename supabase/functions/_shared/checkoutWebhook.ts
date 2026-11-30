// =====================================================================================================
// Avisos do Asaas da NOVA cobrança (subscription_checkouts), chamados pelo asaas-webhook (30/11/2026).
// Idempotente: o mesmo aviso pode chegar mais de uma vez (o webhook já barra o mesmo id de evento, e aqui
// cada passo confere o estado antes de mudar). Nunca apaga histórico financeiro.
// =====================================================================================================
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { addonPeriodEnd, packagesForPlan } from './addonPlans.ts'
import type { AddonPlanKey } from './addonPlans.ts'
import { CHECKOUT_REF_PREFIX } from './billingData.ts'
import { addMonths } from './pricing.ts'

export interface CheckoutPayment {
  id: string
  status?: string
  value: number
  netValue?: number
  dueDate?: string
  paymentDate?: string | null
  clientPaymentDate?: string | null
  creditDate?: string | null
  billingType?: string
  invoiceUrl?: string
  externalReference?: string | null
  subscription?: string | null
  installment?: string | null
  installmentNumber?: number
  customer?: string
  creditCard?: { creditCardNumber?: string; creditCardBrand?: string; creditCardToken?: string } | null
}

const CONFIRMED = new Set(['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED'])
const CHARGEBACK = new Set(['PAYMENT_CHARGEBACK_REQUESTED', 'PAYMENT_CHARGEBACK_DISPUTE', 'PAYMENT_AWAITING_CHARGEBACK_REVERSAL'])
const CYCLE: Record<number, string> = { 1: 'MONTHLY', 6: 'SEMIANNUALLY', 12: 'YEARLY' }

type Admin = SupabaseClient
// deno-lint-ignore no-explicit-any
type Row = Record<string, any>

async function findCheckout(admin: Admin, p: CheckoutPayment): Promise<Row | null> {
  const ref = p.externalReference ?? ''
  if (ref.startsWith(CHECKOUT_REF_PREFIX)) {
    const { data } = await admin.from('subscription_checkouts').select('*').eq('id', ref.slice(CHECKOUT_REF_PREFIX.length)).maybeSingle()
    if (data) return data
  }
  if (p.installment) {
    const { data } = await admin.from('subscription_checkouts').select('*').eq('asaas_installment_id', p.installment).maybeSingle()
    if (data) return data
  }
  if (p.subscription) {
    const { data } = await admin.from('subscription_checkouts').select('*').eq('asaas_subscription_id', p.subscription).maybeSingle()
    if (data) return data
  }
  const { data } = await admin.from('subscription_checkouts').select('*').eq('asaas_payment_id', p.id).maybeSingle()
  return data ?? null
}

/** Pacotes de acesso que um plano libera (Premium = todos; Básico = só os avulsos contratados). */
function packagesOf(plan: string | null, codes: string[]): string[] {
  const out = new Set<string>()
  if (plan === 'premium') for (const k of packagesForPlan('premium' as AddonPlanKey)) out.add(k)
  for (const c of codes) for (const k of packagesForPlan(c as AddonPlanKey)) out.add(k)
  return [...out]
}

async function revokePackages(admin: Admin, communityId: string, profileId: string, keys: string[]) {
  if (keys.length === 0) return
  await admin
    .from('member_package_access')
    .delete()
    .eq('community_id', communityId)
    .eq('profile_id', profileId)
    .in('package', keys)
    .is('granted_by', null) // liberado à mão pela equipe (cortesia): nunca sai sozinho
}

async function logStatus(admin: Admin, subscriptionId: string, from: string | null, to: string, reason: string) {
  if (from === to) return
  await admin.from('subscription_status_history').insert({ subscription_id: subscriptionId, old_status: from, new_status: to, reason })
}

/** Trata o aviso se ele for da nova cobrança. Devolve false quando não é (o webhook segue o fluxo antigo). */
export async function handleCheckoutEvent(admin: Admin, event: string, p: CheckoutPayment, webhookEventId?: string): Promise<boolean> {
  const checkout = await findCheckout(admin, p)
  if (!checkout) return false
  const now = new Date()
  const nowIso = now.toISOString()

  // 1) registro da cobrança (uma linha por pagamento/parcela) e do evento
  const paid = CONFIRMED.has(event)
  const amountCents = Math.round(Number(p.value) * 100)
  const netCents = typeof p.netValue === 'number' ? Math.round(p.netValue * 100) : null
  const chargeRow: Row = {
    subscription_id: checkout.subscription_id,
    checkout_id: checkout.id,
    asaas_payment_id: p.id,
    status: p.status ?? event,
    amount_cents: amountCents,
    due_date: p.dueDate ?? nowIso.slice(0, 10),
    billing_type: p.billingType ?? null,
    invoice_url: p.invoiceUrl ?? null,
    net_value_cents: netCents,
    asaas_fee_cents: netCents !== null ? Math.max(0, amountCents - netCents) : null,
    payment_method: checkout.payment_method,
    installment_count: checkout.installment_count,
    installment_number: p.installmentNumber ?? null,
    asaas_installment_id: p.installment ?? null,
    updated_at: nowIso,
  }
  if (paid) chargeRow.paid_at = new Date(p.clientPaymentDate ?? p.paymentDate ?? nowIso).toISOString()
  if (event === 'PAYMENT_RECEIVED') chargeRow.received_at = new Date(p.creditDate ?? p.paymentDate ?? nowIso).toISOString()
  if (event === 'PAYMENT_REFUNDED') chargeRow.refunded_at = nowIso
  if (CHARGEBACK.has(event)) chargeRow.chargeback_at = nowIso
  if (amountCents > 0) {
    const { data: charge } = await admin.from('payment_charges').upsert(chargeRow, { onConflict: 'asaas_payment_id' }).select('id').maybeSingle()
    await admin.from('payment_charge_events').insert({
      payment_charge_id: charge?.id ?? null,
      asaas_payment_id: p.id,
      event,
      reason: CHARGEBACK.has(event) ? 'chargeback' : event === 'PAYMENT_REFUNDED' ? 'estorno' : null,
      webhook_event_id: webhookEventId ?? null,
    })
  }

  const { data: sub } = await admin.from('subscriptions').select('*').eq('id', checkout.subscription_id).maybeSingle()
  if (!sub) return true

  // 2) pagamento confirmado
  if (paid) {
    // token do cartão (só o servidor guarda; nunca vai ao app nem aos logs)
    let tokenId: string | null = null
    const token = p.creditCard?.creditCardToken
    if (token && p.customer) {
      const last4 = (p.creditCard?.creditCardNumber ?? '').replace(/\D/g, '').slice(-4) || null
      const { data: t } = await admin
        .from('billing_card_tokens')
        .upsert(
          { profile_id: checkout.profile_id, asaas_customer_id: p.customer, token, brand: p.creditCard?.creditCardBrand ?? null, last4 },
          { onConflict: 'profile_id,token' },
        )
        .select('id')
        .maybeSingle()
      tokenId = t?.id ?? null
    }

    if (checkout.status === 'aberto' || checkout.status === 'expirado') {
      // aplica a contratação (uma vez só, mesmo com várias parcelas confirmadas)
      const prevPlan = sub.plan_family as string | null
      const { data: prevItems } = await admin.from('subscription_items').select('addon_code').eq('subscription_id', sub.id).is('removed_at', null)
      const prevCodes = (prevItems ?? []).map((i: Row) => i.addon_code as string)
      const months = Number(checkout.period_months)
      const start =
        checkout.kind === 'renovacao' && sub.current_period_end && Date.parse(sub.current_period_end) > now.getTime()
          ? new Date(sub.current_period_end)
          : now
      const end = addMonths(start, months)
      const { data: claimed } = await admin
        .from('subscription_checkouts')
        .update({ status: 'pago', paid_at: nowIso })
        .eq('id', checkout.id)
        .in('status', ['aberto', 'expirado'])
        .select('id')
      if (!claimed || claimed.length === 0) return true // outra entrega do aviso já aplicou

      await admin
        .from('subscriptions')
        .update({
          status: 'active',
          plan_family: checkout.plan_family,
          period_months: months,
          payment_method: checkout.payment_method,
          installment_count: checkout.installment_count,
          contracted_at: checkout.kind === 'nova' ? nowIso : sub.contracted_at ?? nowIso,
          current_period_start: start.toISOString(),
          current_period_end: end.toISOString(),
          grace_period_ends_at: null,
          auto_renew: true,
          renewal_notice_sent_at: null,
          cancel_requested_at: null,
          cancel_reason: null,
          canceled_at: null,
          price_cents_snapshot: checkout.total_cents,
          billing_cycle_snapshot: CYCLE[months],
          asaas_installment_id: p.installment ?? null,
          ...(tokenId ? { card_token_id: tokenId } : {}),
        })
        .eq('id', sub.id)
      await logStatus(admin, sub.id, sub.status, 'active', `contratação ${checkout.kind} ${checkout.plan_family} ${months}m (${checkout.payment_method})`)

      // avulsos contratados
      const newCodes = (checkout.addon_codes as string[]) ?? []
      const toRemove = prevCodes.filter((c) => !newCodes.includes(c))
      if (toRemove.length) {
        await admin.from('subscription_items').update({ removed_at: nowIso }).eq('subscription_id', sub.id).in('addon_code', toRemove).is('removed_at', null)
      }
      const lines = ((checkout.breakdown as Row)?.lines ?? []) as Row[]
      for (const code of newCodes.filter((c) => !prevCodes.includes(c))) {
        const line = lines.find((l) => l.code === code)
        await admin.from('subscription_items').insert({ subscription_id: sub.id, addon_code: code, unit_price_cents: Math.max(1, Number(line?.total_cents ?? 1)) })
      }
      // acesso: tira o que saiu e libera o que entrou
      const before = packagesOf(prevPlan, prevCodes)
      const after = packagesOf(checkout.plan_family, newCodes)
      await revokePackages(admin, checkout.community_id, checkout.profile_id, before.filter((k) => !after.includes(k)))
      for (const pkg of after) {
        await admin
          .from('member_package_access')
          .upsert({ community_id: checkout.community_id, profile_id: checkout.profile_id, package: pkg }, { onConflict: 'community_id,profile_id,package', ignoreDuplicates: true })
      }
      // aceito: avisa no sino
      await admin.from('notifications').insert({
        profile_id: checkout.profile_id,
        type: 'billing',
        title: 'Pagamento confirmado',
        body: `O seu plano está ativo até ${end.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}. Obrigada por fazer parte do Círcula!`,
      })
      return true
    }

    // cartão mensal: cada mês pago estende o acesso em um mês (a partir do vencimento)
    if (checkout.status === 'pago' && checkout.asaas_subscription_id && p.subscription === checkout.asaas_subscription_id) {
      const next = addonPeriodEnd(p.dueDate, 'MONTHLY', sub.current_period_end ?? null, now)
      if (next) {
        await admin.from('subscriptions').update({ status: 'active', current_period_end: next.toISOString(), grace_period_ends_at: null }).eq('id', sub.id)
        await logStatus(admin, sub.id, sub.status, 'active', 'mensalidade paga')
      }
    }
    return true
  }

  // 3) atraso
  if (event === 'PAYMENT_OVERDUE') {
    if (checkout.status === 'aberto') {
      await admin.from('subscription_checkouts').update({ status: 'expirado' }).eq('id', checkout.id).eq('status', 'aberto')
    } else if (sub.status === 'active') {
      await admin.from('subscriptions').update({ status: 'past_due' }).eq('id', sub.id)
      await logStatus(admin, sub.id, 'active', 'past_due', 'pagamento em atraso')
    }
    return true
  }

  // 4) cobrança apagada antes de pagar
  if (event === 'PAYMENT_DELETED') {
    if (checkout.status === 'aberto') await admin.from('subscription_checkouts').update({ status: 'cancelado' }).eq('id', checkout.id).eq('status', 'aberto')
    return true
  }

  // 5) estorno integral ou chargeback: suspende o acesso daquela contratação (o histórico fica)
  if (event === 'PAYMENT_REFUNDED' || CHARGEBACK.has(event)) {
    if (checkout.status !== 'pago') return true
    const newStatus = CHARGEBACK.has(event) ? 'chargeback' : 'canceled'
    const { data: items } = await admin.from('subscription_items').select('addon_code').eq('subscription_id', sub.id).is('removed_at', null)
    const keys = packagesOf(sub.plan_family, (items ?? []).map((i: Row) => i.addon_code as string))
    await revokePackages(admin, checkout.community_id, checkout.profile_id, keys)
    await admin
      .from('subscriptions')
      .update({ status: newStatus, current_period_end: nowIso, auto_renew: false, canceled_at: sub.canceled_at ?? nowIso })
      .eq('id', sub.id)
    await logStatus(admin, sub.id, sub.status, newStatus, CHARGEBACK.has(event) ? `chargeback (${event})` : 'estorno')
    if (event === 'PAYMENT_REFUNDED') {
      await admin.from('refund_requests').update({ status: 'reembolsado', updated_at: nowIso }).eq('subscription_id', sub.id).eq('status', 'solicitado')
    }
    return true
  }

  return true
}

/** Tira o token do cartão do payload antes de guardar o aviso (o token só fica em billing_card_tokens). */
export function redactPayload(payload: Row): Row {
  const copy = JSON.parse(JSON.stringify(payload ?? {}))
  if (copy?.payment?.creditCard?.creditCardToken) copy.payment.creditCard.creditCardToken = '[guardado à parte]'
  return copy
}
