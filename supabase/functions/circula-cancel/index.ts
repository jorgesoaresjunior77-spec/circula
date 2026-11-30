import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { asaasFetch } from '../_shared/asaas.ts'
import { packagesForPlan } from '../_shared/addonPlans.ts'
import type { AddonPlanKey } from '../_shared/addonPlans.ts'
import { withinRegretWindow } from '../_shared/pricing.ts'

// =====================================================================================================
// circula-cancel (30/11/2026): cancelamento da assinatura da nova cobrança.
//   • action 'arrependimento': até N dias (billing_settings.regret_days, padrão 7) da contratação, direito de
//     arrependimento (CDC): estorno INTEGRAL no Asaas e o acesso termina agora.
//       - cartão parcelado: POST /v3/installments/{id}/refund (o parcelamento inteiro);
//       - Pix/boleto: POST /v3/payments/{id}/refund;
//       - cartão mensal: estorna a mensalidade paga e apaga a assinatura recorrente.
//   • action 'cancelar_renovacao': depois disso, sem reembolso proporcional. A renovação é desligada e o
//     acesso CONTINUA até o fim do período pago (no cartão mensal, a assinatura recorrente é apagada no Asaas).
// Tudo fica registrado em refund_requests (data, motivo, situação e referência do Asaas). Nada é apagado.
// =====================================================================================================

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })
  try {
    const supabaseUser = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const {
      data: { user },
    } = await supabaseUser.auth.getUser()
    if (!user) return json(401, { error: 'Sem sessão ativa.' })

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
    const communityId = String(body.community_id ?? '')
    const action = body.action
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 1000) : null
    if (action !== 'arrependimento' && action !== 'cancelar_renovacao') return json(400, { error: 'Ação inválida.', code: 'INVALID_ACTION' })

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: sub } = await admin
      .from('subscriptions')
      .select('*')
      .eq('subject', 'community')
      .eq('profile_id', user.id)
      .eq('community_id', communityId)
      .maybeSingle()
    if (!sub || !sub.plan_family) return json(404, { error: 'Você não tem um plano contratado.', code: 'NO_PLAN' })
    if (sub.status !== 'active' && sub.status !== 'past_due') return json(409, { error: 'Este plano já não está ativo.', code: 'NOT_ACTIVE' })

    const { data: settings } = await admin.from('billing_settings').select('regret_days').eq('id', 1).maybeSingle()
    const regretDays = Number(settings?.regret_days ?? 7)
    const nowIso = new Date().toISOString()

    // contratação paga mais recente (a que está valendo)
    const { data: checkout } = await admin
      .from('subscription_checkouts')
      .select('*')
      .eq('subscription_id', sub.id)
      .eq('status', 'pago')
      .order('paid_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (action === 'arrependimento') {
      const contracted = (checkout?.paid_at as string | null) ?? (sub.contracted_at as string | null)
      if (!contracted || !withinRegretWindow(contracted, new Date(), regretDays)) {
        return json(409, {
          error: `O prazo de arrependimento é de ${regretDays} dias a partir da contratação. Você ainda pode cancelar a renovação: o acesso continua até o fim do período pago.`,
          code: 'REGRET_EXPIRED',
        })
      }
      if (!checkout) return json(409, { error: 'Não encontramos o pagamento desta contratação.', code: 'NO_PAYMENT' })
      let asaasRef: string | null = null
      let refundCents = Number(checkout.total_cents)
      try {
        if (checkout.asaas_installment_id) {
          await asaasFetch(`/installments/${checkout.asaas_installment_id}/refund`, { method: 'POST', body: JSON.stringify({}) })
          asaasRef = `installment:${checkout.asaas_installment_id}`
        } else if (checkout.asaas_subscription_id) {
          const { data: lastPaid } = await admin
            .from('payment_charges')
            .select('asaas_payment_id, amount_cents')
            .eq('checkout_id', checkout.id)
            .not('paid_at', 'is', null)
            .order('paid_at', { ascending: false })
            .limit(1)
            .maybeSingle()
          if (lastPaid?.asaas_payment_id) {
            await asaasFetch(`/payments/${lastPaid.asaas_payment_id}/refund`, { method: 'POST', body: JSON.stringify({ description: 'Direito de arrependimento' }) })
            refundCents = Number(lastPaid.amount_cents)
          }
          await asaasFetch(`/subscriptions/${checkout.asaas_subscription_id}`, { method: 'DELETE' })
          asaasRef = `subscription:${checkout.asaas_subscription_id}`
        } else if (checkout.asaas_payment_id) {
          await asaasFetch(`/payments/${checkout.asaas_payment_id}/refund`, { method: 'POST', body: JSON.stringify({ description: 'Direito de arrependimento' }) })
          asaasRef = `payment:${checkout.asaas_payment_id}`
        }
      } catch (err) {
        await admin.from('refund_requests').insert({
          subscription_id: sub.id,
          profile_id: user.id,
          reason,
          kind: 'arrependimento',
          status: 'falhou',
          refund_amount_cents: refundCents,
          asaas_reference: asaasRef,
        })
        console.error('circula-cancel: estorno falhou', (err as Error).message.slice(0, 300))
        return json(502, { error: 'Não foi possível pedir o estorno agora. Tente de novo ou fale com o suporte pelo Help Nutri.', code: 'ASAAS_FAILED' })
      }
      // acesso termina agora (o webhook do estorno confirma o reembolso)
      const { data: items } = await admin.from('subscription_items').select('addon_code').eq('subscription_id', sub.id).is('removed_at', null)
      const keys = new Set<string>()
      if (sub.plan_family === 'premium') for (const k of packagesForPlan('premium' as AddonPlanKey)) keys.add(k)
      for (const i of items ?? []) for (const k of packagesForPlan(i.addon_code as AddonPlanKey)) keys.add(k)
      if (keys.size) {
        await admin.from('member_package_access').delete().eq('community_id', communityId).eq('profile_id', user.id).in('package', [...keys]).is('granted_by', null)
      }
      await admin
        .from('subscriptions')
        .update({ status: 'canceled', auto_renew: false, cancel_requested_at: nowIso, cancel_reason: reason, canceled_at: nowIso, current_period_end: nowIso })
        .eq('id', sub.id)
      await admin.from('subscription_status_history').insert({ subscription_id: sub.id, old_status: sub.status, new_status: 'canceled', reason: 'direito de arrependimento' })
      await admin.from('refund_requests').insert({
        subscription_id: sub.id,
        profile_id: user.id,
        reason,
        kind: 'arrependimento',
        status: 'solicitado',
        canceled_at: nowIso,
        refund_amount_cents: refundCents,
        asaas_reference: asaasRef,
      })
      return json(200, { ok: true, refunded: true })
    }

    // cancelar a renovação: sem reembolso; acesso até o fim do período pago
    if (checkout?.asaas_subscription_id) {
      try {
        await asaasFetch(`/subscriptions/${checkout.asaas_subscription_id}`, { method: 'DELETE' })
      } catch (err) {
        console.error('circula-cancel: não apagou a assinatura recorrente', (err as Error).message.slice(0, 300))
        return json(502, { error: 'Não foi possível cancelar agora. Tente de novo em instantes.', code: 'ASAAS_FAILED' })
      }
    }
    await admin.from('subscriptions').update({ auto_renew: false, cancel_requested_at: nowIso, cancel_reason: reason }).eq('id', sub.id)
    await admin.from('refund_requests').insert({
      subscription_id: sub.id,
      profile_id: user.id,
      reason,
      kind: 'cancelamento_renovacao',
      status: 'sem_reembolso',
      canceled_at: nowIso,
      asaas_reference: checkout?.asaas_subscription_id ? `subscription:${checkout.asaas_subscription_id}` : null,
    })
    return json(200, { ok: true, accessUntil: sub.current_period_end })
  } catch (error) {
    console.error('circula-cancel: erro inesperado', (error as Error).message)
    return json(500, { error: 'Erro inesperado.' })
  }
})
