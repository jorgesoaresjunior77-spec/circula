// =====================================================================================================
// Renovação e vencimento da NOVA cobrança (30/11/2026), chamados pela billing-daily-sweep.
//   1. Aviso antes da renovação (semestral/anual): billing_settings.renewal_notice_days (7 a 15) antes do fim.
//   2. Renovação (semestral/anual com renovação ligada), no último dia do período:
//      • cartão com token: nova compra parcelada com o cartão guardado (creditCardToken);
//        se o Asaas recusar o token, cai para a fatura (a pessoa digita o cartão de novo);
//      • Pix/boleto: nova cobrança à vista e o link no sino.
//      O preço é o vigente na data (tabelas), como toda contratação nova.
//   3. Vencimento: período acabou há mais de 3 dias sem pagamento -> 'expired' e o acesso sai.
// O cartão mensal renova sozinho no Asaas (assinatura recorrente) e não passa por aqui.
// =====================================================================================================
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { asaasFetch } from './asaas.ts'
import { packagesForPlan } from './addonPlans.ts'
import type { AddonPlanKey } from './addonPlans.ts'
import { CHECKOUT_REF_PREFIX, loadPricing, todayBrasilia } from './billingData.ts'
import { quote } from './pricing.ts'
import type { PaymentMethod, PeriodMonths, PlanFamily } from './pricing.ts'

type Admin = SupabaseClient
// deno-lint-ignore no-explicit-any
type Row = Record<string, any>
type Notify = (subId: string, profileId: string, milestone: string, title: string, body: string) => Promise<boolean>

const DAY = 86_400_000
const brDate = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })

export async function runRenewals(admin: Admin, notify: Notify): Promise<{ notices: number; renewals: number; expired: number }> {
  const now = Date.now()
  let notices = 0
  let renewals = 0
  let expired = 0
  const { data: settings } = await admin.from('billing_settings').select('renewal_notice_days').eq('id', 1).maybeSingle()
  const noticeDays = Number(settings?.renewal_notice_days ?? 10)

  const { data: subs } = await admin
    .from('subscriptions')
    .select('*')
    .eq('subject', 'community')
    .not('plan_family', 'is', null)
    .in('status', ['active', 'past_due'])
  for (const sub of (subs ?? []) as Row[]) {
    const end = sub.current_period_end ? Date.parse(sub.current_period_end) : null
    if (!end) continue
    const months = Number(sub.period_months)

    // 3) vencido há mais de 3 dias, sem renovação paga
    if (end < now - 3 * DAY) {
      const { data: items } = await admin.from('subscription_items').select('addon_code').eq('subscription_id', sub.id).is('removed_at', null)
      const keys = new Set<string>()
      if (sub.plan_family === 'premium') for (const k of packagesForPlan('premium' as AddonPlanKey)) keys.add(k)
      for (const i of items ?? []) for (const k of packagesForPlan(i.addon_code as AddonPlanKey)) keys.add(k)
      if (keys.size) {
        await admin.from('member_package_access').delete().eq('community_id', sub.community_id).eq('profile_id', sub.profile_id).in('package', [...keys]).is('granted_by', null)
      }
      await admin.from('subscriptions').update({ status: 'expired' }).eq('id', sub.id).in('status', ['active', 'past_due'])
      await admin.from('subscription_status_history').insert({ subscription_id: sub.id, old_status: sub.status, new_status: 'expired', reason: 'período encerrado sem renovação' })
      await notify(sub.id, sub.profile_id, `expirou:${sub.current_period_end}`, 'Seu plano terminou', 'O período do seu plano acabou. Para continuar no Círcula, escolha um plano em Planos e Assinaturas.')
      expired += 1
      continue
    }
    if (months <= 1 || !sub.auto_renew) continue

    // 1) aviso antes da renovação
    if (end - noticeDays * DAY <= now && !sub.renewal_notice_sent_at) {
      const ok = await notify(
        sub.id,
        sub.profile_id,
        `renovacao:${sub.current_period_end}`,
        'Seu plano vai renovar',
        `O seu plano de ${months} meses renova em ${brDate(sub.current_period_end)}. Se não quiser renovar, cancele a renovação em Planos e Assinaturas: o acesso continua até essa data.`,
      )
      if (ok) {
        await admin.from('subscriptions').update({ renewal_notice_sent_at: new Date().toISOString() }).eq('id', sub.id)
        notices += 1
      }
    }

    // 2) renovação no último dia (uma contratação de renovação por período)
    if (end - DAY > now) continue
    const { data: openRenewal } = await admin
      .from('subscription_checkouts')
      .select('id')
      .eq('subscription_id', sub.id)
      .eq('kind', 'renovacao')
      .gte('created_at', new Date(end - 15 * DAY).toISOString())
      .maybeSingle()
    if (openRenewal) continue
    const { data: items } = await admin.from('subscription_items').select('addon_code').eq('subscription_id', sub.id).is('removed_at', null)
    const addonCodes = (items ?? []).map((i: Row) => i.addon_code as string)
    let q
    try {
      q = quote(await loadPricing(admin), {
        plan: sub.plan_family as PlanFamily,
        months: months as PeriodMonths,
        method: (sub.payment_method ?? 'cartao') as PaymentMethod,
        addons: sub.plan_family === 'basico' ? addonCodes : [],
      })
    } catch (e) {
      console.error('renovação: preço indisponível', sub.id, (e as Error).message)
      continue
    }
    const installments = sub.payment_method === 'cartao' ? Number(sub.installment_count ?? months) : 1
    const { data: customer } = await admin.from('asaas_customers').select('asaas_customer_id').eq('profile_id', sub.profile_id).maybeSingle()
    if (!customer?.asaas_customer_id) continue
    const { data: row } = await admin
      .from('subscription_checkouts')
      .insert({
        profile_id: sub.profile_id,
        community_id: sub.community_id,
        subscription_id: sub.id,
        kind: 'renovacao',
        plan_family: sub.plan_family,
        period_months: months,
        payment_method: sub.payment_method ?? 'cartao',
        installment_count: installments,
        addon_codes: q.lines.filter((l) => l.kind === 'avulso').map((l) => l.code),
        breakdown: q,
        total_cents: q.total_cents,
      })
      .select('id')
      .maybeSingle()
    if (!row) continue // já existe outra contratação em aberto
    const ref = `${CHECKOUT_REF_PREFIX}${row.id}`
    const description = `Círcula — renovação (${months} meses)`
    let payment: Row | null = null
    try {
      if (sub.payment_method === 'cartao') {
        const { data: tok } = sub.card_token_id
          ? await admin.from('billing_card_tokens').select('token').eq('id', sub.card_token_id).is('revoked_at', null).maybeSingle()
          : { data: null }
        const base = { customer: customer.asaas_customer_id, billingType: 'CREDIT_CARD', installmentCount: installments, totalValue: q.total_cents / 100, dueDate: todayBrasilia(), description, externalReference: ref }
        try {
          payment = await asaasFetch('/payments', { method: 'POST', body: JSON.stringify(tok?.token ? { ...base, creditCardToken: tok.token } : base) })
        } catch {
          payment = await asaasFetch('/payments', { method: 'POST', body: JSON.stringify(base) }) // sem token: a pessoa paga na fatura
        }
      } else {
        payment = await asaasFetch('/payments', {
          method: 'POST',
          body: JSON.stringify({
            customer: customer.asaas_customer_id,
            billingType: sub.payment_method === 'pix' ? 'PIX' : 'BOLETO',
            value: q.total_cents / 100,
            dueDate: todayBrasilia(3),
            description,
            externalReference: ref,
          }),
        })
      }
    } catch (err) {
      await admin.from('subscription_checkouts').update({ status: 'falhou' }).eq('id', row.id)
      console.error('renovação: Asaas falhou', sub.id, (err as Error).message.slice(0, 300))
      continue
    }
    await admin
      .from('subscription_checkouts')
      .update({ asaas_payment_id: payment?.id ?? null, asaas_installment_id: payment?.installment ?? null, invoice_url: payment?.invoiceUrl ?? null })
      .eq('id', row.id)
    if (payment?.status !== 'CONFIRMED' && payment?.status !== 'RECEIVED') {
      await notify(
        sub.id,
        sub.profile_id,
        `renovar-pagar:${sub.current_period_end}`,
        'Renove o seu plano',
        `O seu plano termina em ${brDate(sub.current_period_end)}. A cobrança da renovação já está pronta: abra Planos e Assinaturas para pagar.`,
      )
    }
    renewals += 1
  }
  return { notices, renewals, expired }
}
