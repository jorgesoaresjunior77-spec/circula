import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { addCycleMonths, asaasFetch } from '../_shared/asaas.ts'
import { timingSafeEqualStrings } from '../_shared/security.ts'
import { classifyWebhookPayload } from '../_shared/webhookPayload.ts'
import { isNoSplitSubscription } from '../_shared/communitySplitMode.ts'
import { addonPeriodEnd, fixedPeriodEnd, installmentPeriodEnd, packagesForPlan } from '../_shared/addonPlans.ts'
import type { AddonPlanKey } from '../_shared/addonPlans.ts'
import { handleCheckoutEvent, redactPayload } from '../_shared/checkoutWebhook.ts'

const WEBHOOK_TOKEN = Deno.env.get('ASAAS_WEBHOOK_TOKEN') ?? ''

const CONFIRMED_EVENTS = new Set(['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED'])
const OVERDUE_EVENTS = new Set(['PAYMENT_OVERDUE'])

// --- Etapa 4.3: pagamento avulso de produto (externalReference = product_order:<order_id>) ---
const PRODUCT_ORDER_PREFIX = 'product_order:'
const DELETED_EVENTS = new Set(['PAYMENT_DELETED'])
const REFUND_EVENTS = new Set(['PAYMENT_REFUNDED'])
const CHARGEBACK_EVENTS = new Set(['PAYMENT_CHARGEBACK_REQUESTED', 'PAYMENT_CHARGEBACK'])
// estados de product_orders.financial_status a partir dos quais ainda se pode avancar
const PRODUCT_ORDER_ADVANCEABLE = ['pending', 'confirmed', 'overdue']

type AsaasPayment = {
  id: string
  subscription?: string
  status: string
  dueDate: string
  value: number
  netValue?: number
  billingType?: string
  invoiceUrl?: string
  externalReference?: string
  /** Id do parcelamento (cobrança única dividida em parcelas no cartão). */
  installment?: string
  installmentNumber?: number
  paymentDate?: string
  clientPaymentDate?: string
}

const ADDON_REF_PREFIX = 'addon:'

type Admin = ReturnType<typeof createClient>

// =====================================================================
// FASE 16.2.4-B — eventos Asaas de ASSINATURA DE COMUNIDADE
// =====================================================================
// Chamado só quando `payment.subscription` casa uma `subscriptions` com
// `subject='community'`. O ramo `subject='platform'` (assinatura da
// Professional) segue no caminho original, INALTERADO.
//
// Garante, de forma idempotente / à prova de retry:
//   • payment_charges (1 por asaas_payment_id) + reconciliação de split
//     (net_value_cents / split_professional_cents / split_circula_cents /
//     asaas_fee_cents) nos eventos confirmados;
//   • subscription_payouts kind='sale' (1 por (subscription_id,
//     payment_charge_id, kind)) — native: status='paid'; ledger:
//     status='pending';
//   • extensão do período por base determinística (dueDate + 1 ciclo) com
//     guarda `current_period_end < alvo` -> CONFIRMED e RECEIVED do mesmo
//     payment.id NÃO estendem duas vezes;
//   • reativação a partir de trial/active/past_due/blocked (nunca canceled);
//   • PAYMENT_OVERDUE -> past_due + grace 3d (só de trial/active);
//   • PAYMENT_REFUNDED / CHARGEBACK* -> subscription 'blocked' (revoga
//     acesso via trigger de sync) + subscription_payouts kind='reversal'
//     status='reversed'.
// Snapshots congelados em `subscriptions` são a fonte do split; o webhook
// NUNCA re-resolve `resolve_split`.
// =====================================================================
async function handleCommunitySubscriptionEvent(
  admin: Admin,
  event: string,
  payment: AsaasPayment,
  subscription: Record<string, unknown>,
) {
  const nowIso = new Date().toISOString()
  const valueCents = Math.round(payment.value * 100)
  const netCents = typeof payment.netValue === 'number' ? Math.round(payment.netValue * 100) : null

  const isConfirmed = CONFIRMED_EVENTS.has(event)
  const isOverdue = OVERDUE_EVENTS.has(event)
  const isRefund = REFUND_EVENTS.has(event)
  const isChargeback = CHARGEBACK_EVENTS.has(event)

  const subId = subscription.id as string
  const communityId = subscription.community_id as string
  const circulaPercent = Number(subscription.circula_percent_snapshot ?? 10)
  const splitModel = (subscription.split_model_snapshot as 'native' | 'ledger' | null) ?? 'ledger'
  const status = subscription.status as string
  const noSplit = isNoSplitSubscription(subscription)

  // dona da comunidade — destino (implícito) do repasse
  const { data: community } = await admin
    .from('communities')
    .select('owner_id')
    .eq('id', communityId)
    .maybeSingle()
  const ownerId = (community?.owner_id as string | undefined) ?? null

  // I-2: se ESTA cobrança já foi estornada/chargeback (existe um payout
  // kind='reversal' para ela), um evento confirmado reprocessado ou
  // re-entregue é NO-OP TOTAL — não reabre a cobrança (mantém o status
  // REFUNDED/CHARGEBACK), não recria o sale, não reativa o acesso.
  // Idempotência por payment.id preservada; regra normal de venda/payout
  // INALTERADA quando ainda não existe reversal.
  if (isConfirmed) {
    const { data: priorCharge } = await admin
      .from('payment_charges')
      .select('id')
      .eq('asaas_payment_id', payment.id)
      .maybeSingle()
    if (priorCharge?.id) {
      const { data: priorReversal } = await admin
        .from('subscription_payouts')
        .select('id')
        .eq('subscription_id', subId)
        .eq('payment_charge_id', priorCharge.id)
        .eq('kind', 'reversal')
        .maybeSingle()
      if (priorReversal) {
        console.log('asaas-webhook: evento confirmado ignorado — cobrança já estornada', subId, payment.id)
        return
      }
    }
  }

  // ---- payment_charges: upsert PARCIAL ----
  // Só grava paid_at / reconciliação em evento confirmado; nunca zera
  // paid_at ou invoice_url num evento posterior (refund etc.).
  const chargeRow: Record<string, unknown> = {
    subscription_id: subId,
    asaas_payment_id: payment.id,
    status: payment.status,
    amount_cents: valueCents,
    due_date: payment.dueDate,
  }
  if (payment.billingType) chargeRow.billing_type = payment.billingType
  if (payment.invoiceUrl) chargeRow.invoice_url = payment.invoiceUrl
  if (isConfirmed) chargeRow.paid_at = nowIso
  if (isConfirmed && netCents !== null) {
    const splitCircula = Math.max(0, Math.round((netCents * circulaPercent) / 100))
    chargeRow.net_value_cents = netCents
    chargeRow.split_circula_cents = splitCircula
    chargeRow.split_professional_cents = Math.max(0, netCents - splitCircula)
    chargeRow.asaas_fee_cents = Math.max(0, valueCents - netCents)
  }

  const { error: chargeErr } = await admin
    .from('payment_charges')
    .upsert(chargeRow, { onConflict: 'asaas_payment_id' })
  if (chargeErr) {
    console.error('asaas-webhook: falha payment_charges (community)', subId, chargeErr)
    throw chargeErr
  }

  const { data: charge } = await admin
    .from('payment_charges')
    .select('id')
    .eq('asaas_payment_id', payment.id)
    .maybeSingle()
  const chargeId = (charge?.id as string | undefined) ?? null

  // ---- eventos confirmados ----
  if (isConfirmed) {
    // 1) subscription_payouts (sale) — idempotente pela unique
    //    (subscription_id, payment_charge_id, kind)
    // Split desligado (COMMUNITY_SPLIT_MODE=off): 100% plataforma, sem repasse.
    if (noSplit) {
      // nada a registrar em subscription_payouts; payment_charges já é a receita
    } else if (chargeId && ownerId) {
      const grossCents = Number(subscription.price_cents_snapshot ?? valueCents)
      const asaasFeeCents = netCents !== null ? Math.max(0, valueCents - netCents) : 0
      let netAmountCents: number
      let circulaFeeCents: number
      let payoutStatus: 'paid' | 'pending'

      if (splitModel === 'native') {
        const basis = netCents ?? valueCents
        const splitCircula = Math.max(0, Math.round((basis * circulaPercent) / 100))
        netAmountCents = Math.max(0, basis - splitCircula)
        circulaFeeCents = splitCircula
        payoutStatus = 'paid'
      } else {
        const snapProf = Number(subscription.professional_amount_cents_snapshot ?? 0)
        const snapCircula = Number(subscription.circula_amount_cents_snapshot ?? 0)
        netAmountCents = Math.max(0, snapProf || Math.max(0, grossCents - snapCircula))
        circulaFeeCents = Math.max(0, snapCircula || Math.max(0, grossCents - netAmountCents))
        payoutStatus = 'pending'
      }

      const { error: payoutErr } = await admin.from('subscription_payouts').upsert(
        {
          subscription_id: subId,
          payment_charge_id: chargeId,
          community_id: communityId,
          professional_id: ownerId,
          kind: 'sale',
          split_model: splitModel,
          gross_amount_cents: grossCents,
          asaas_fee_cents: asaasFeeCents,
          circula_fee_cents: circulaFeeCents,
          net_amount_cents: netAmountCents,
          status: payoutStatus,
        },
        { onConflict: 'subscription_id,payment_charge_id,kind', ignoreDuplicates: true },
      )
      if (payoutErr && payoutErr.code !== '23505') {
        console.error('asaas-webhook: falha subscription_payouts (sale)', subId, payoutErr)
        throw payoutErr
      }
    } else if (!ownerId) {
      console.error('asaas-webhook: comunidade sem owner_id, payout não criado', communityId)
    }

    // 2) período — base determinística (dueDate + 1 ciclo); só avança.
    const cycle =
      (subscription.billing_cycle_snapshot as string | null) ??
      ((subscription.billing_plans as { billing_cycle?: string } | null)?.billing_cycle ?? 'MONTHLY')
    const targetEnd = addCycleMonths(
      new Date(payment.dueDate),
      cycle as 'MONTHLY' | 'SEMIANNUALLY' | 'YEARLY',
    ).toISOString()

    const { error: periodErr } = await admin
      .from('subscriptions')
      .update({ current_period_end: targetEnd })
      .eq('id', subId)
      .lt('current_period_end', targetEnd)
    if (periodErr) {
      console.error('asaas-webhook: falha estender período (community)', subId, periodErr)
      throw periodErr
    }

    // 3) estado — reativa de trial/active/past_due/blocked (nunca canceled)
    const { error: stateErr } = await admin
      .from('subscriptions')
      .update({ status: 'active', grace_period_ends_at: null })
      .eq('id', subId)
      .in('status', ['trial', 'active', 'past_due', 'blocked'])
    if (stateErr) {
      console.error('asaas-webhook: falha reativar (community)', subId, stateErr)
      throw stateErr
    }
    return
  }

  // ---- overdue ----
  if (isOverdue) {
    if (status === 'trial' || status === 'active') {
      const graceEnds = new Date()
      graceEnds.setUTCDate(graceEnds.getUTCDate() + 3)
      const { error } = await admin
        .from('subscriptions')
        .update({ status: 'past_due', grace_period_ends_at: graceEnds.toISOString() })
        .eq('id', subId)
        .in('status', ['trial', 'active'])
      if (error) {
        console.error('asaas-webhook: falha past_due (community)', subId, error)
        throw error
      }
    }
    return
  }

  // ---- refund / chargeback -> revoga acesso + reversal ----
  if (isRefund || isChargeback) {
    // 'blocked' (não 'canceled'): o trigger sync_membership_from_subscription
    // mapeia canceled->membership 'active', o que NÃO revogaria o acesso.
    // I-3: 'canceled' TAMBÉM entra no bloqueio — uma cobrança estornada
    // deve revogar o acesso mesmo que a Member já tivesse cancelado
    // (senão ela ficaria com acesso até o fim do período já pago).
    const { error: subErr } = await admin
      .from('subscriptions')
      .update({ status: 'blocked' })
      .eq('id', subId)
      .in('status', ['trial', 'active', 'past_due', 'blocked', 'canceled'])
    if (subErr) {
      console.error('asaas-webhook: falha bloquear (refund/chargeback)', subId, subErr)
      throw subErr
    }

    if (!noSplit && chargeId && ownerId) {
      const { data: salePayout } = await admin
        .from('subscription_payouts')
        .select('split_model, gross_amount_cents, asaas_fee_cents, circula_fee_cents, net_amount_cents')
        .eq('subscription_id', subId)
        .eq('payment_charge_id', chargeId)
        .eq('kind', 'sale')
        .maybeSingle()

      const { error: revErr } = await admin.from('subscription_payouts').upsert(
        {
          subscription_id: subId,
          payment_charge_id: chargeId,
          community_id: communityId,
          professional_id: ownerId,
          kind: 'reversal',
          split_model: (salePayout?.split_model as string | undefined) ?? splitModel,
          gross_amount_cents:
            Number(salePayout?.gross_amount_cents ?? subscription.price_cents_snapshot ?? valueCents),
          asaas_fee_cents: Number(salePayout?.asaas_fee_cents ?? 0),
          circula_fee_cents: Number(
            salePayout?.circula_fee_cents ?? subscription.circula_amount_cents_snapshot ?? 0,
          ),
          net_amount_cents: Number(
            salePayout?.net_amount_cents ?? subscription.professional_amount_cents_snapshot ?? 0,
          ),
          status: 'reversed',
          reversed_at: nowIso,
        },
        { onConflict: 'subscription_id,payment_charge_id,kind', ignoreDuplicates: true },
      )
      if (revErr && revErr.code !== '23505') {
        console.error('asaas-webhook: falha subscription_payouts (reversal)', subId, revErr)
        throw revErr
      }
    }
    return
  }

  // PAYMENT_CREATED / PAYMENT_DELETED / outros: o upsert de status acima já
  // registrou; nenhuma transição de assinatura.
  console.log('asaas-webhook: evento de assinatura de comunidade sem transição', event, subId)
}

// Assinatura avulsa (addon_subscriptions): pagamento confirmado ativa a linha e
// libera o pacote em member_package_access; atraso marca past_due (o
// billing-daily-sweep retira o pacote se o atraso passar da tolerância);
// estorno ou chargeback cancelam e retiram o pacote. Idempotente.
async function handleAddonSubscriptionEvent(
  admin: ReturnType<typeof createClient>,
  event: string,
  payment: AsaasPayment,
) {
  // Assinatura recorrente: pelo id da assinatura. Contrato parcelado: pelo id do parcelamento
  // ou pela externalReference addon:<id>.
  // deno-lint-ignore no-explicit-any
  let addon: any = null
  if (payment.subscription) {
    const { data } = await admin.from('addon_subscriptions').select('*').eq('asaas_subscription_id', payment.subscription).maybeSingle()
    addon = data
  }
  if (!addon && payment.installment) {
    const { data } = await admin.from('addon_subscriptions').select('*').eq('asaas_installment_id', payment.installment).maybeSingle()
    addon = data
  }
  const ref = payment.externalReference ?? ''
  if (!addon && ref.startsWith(ADDON_REF_PREFIX)) {
    const id = ref.slice(ADDON_REF_PREFIX.length)
    if (/^[0-9a-f-]{36}$/i.test(id)) {
      const { data } = await admin.from('addon_subscriptions').select('*').eq('id', id).maybeSingle()
      addon = data
    }
  }
  if (!addon) return
  const isInstallment = !!addon.asaas_installment_id || ((addon.installment_count as number | null) ?? 1) > 1

  // Registro financeiro de cada pagamento (idempotente por asaas_payment_id).
  try {
    const paid = CONFIRMED_EVENTS.has(event)
    await admin.from('addon_payments').upsert(
      {
        addon_subscription_id: addon.id,
        profile_id: addon.profile_id,
        community_id: addon.community_id,
        asaas_payment_id: payment.id,
        status: payment.status,
        amount_cents: Math.round(payment.value * 100),
        net_value_cents: typeof payment.netValue === 'number' ? Math.round(payment.netValue * 100) : null,
        due_date: payment.dueDate ?? null,
        ...(paid ? { paid_at: new Date(payment.clientPaymentDate ?? payment.paymentDate ?? Date.now()).toISOString() } : {}),
        billing_type: payment.billingType ?? null,
        invoice_url: payment.invoiceUrl ?? null,
        installment_number: payment.installmentNumber ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'asaas_payment_id' },
    )
  } catch (recordError) {
    console.error('asaas-webhook: falha ao registrar pagamento avulso', addon.id, payment.id, recordError)
  }

  const packages = packagesForPlan(addon.plan_key as AddonPlanKey, addon.bundle_keys as string[] | null)
  const now = new Date()

  if (CONFIRMED_EVENTS.has(event)) {
    // Assinatura cancelada (estorno, chargeback) nunca reabre por um evento
    // reentregue: o acesso só volta com uma assinatura nova.
    if (addon.status === 'canceled') {
      console.log('asaas-webhook: pagamento confirmado ignorado — assinatura avulsa cancelada', addon.id, payment.id)
      return
    }
    const cycle = addon.billing_cycle as 'MONTHLY' | 'SEMIANNUALLY' | 'YEARLY'
    // Recorrente: o fim do período parte do VENCIMENTO da cobrança (PAYMENT_CONFIRMED e
    // PAYMENT_RECEIVED do mesmo pagamento não somam dois ciclos).
    // Parcelado: a vigência é fixa (6 ou 12 meses a partir da primeira confirmação) e as
    // parcelas seguintes NÃO estendem o período.
    const currentEnd = (addon.current_period_end as string | null) ?? null
    let newEnd: Date | null
    if (isInstallment && !addon.asaas_installment_id) {
      // Parcelado mensal (assinatura com N cobranças): cada parcela paga libera a fração da vigência,
      // contada do primeiro pagamento. Reentregas do mesmo pagamento não contam duas vezes.
      const { data: paidRows } = await admin
        .from('addon_payments')
        .select('asaas_payment_id, paid_at')
        .eq('addon_subscription_id', addon.id)
        .not('paid_at', 'is', null)
        .order('paid_at', { ascending: true })
      const paidCount = new Set((paidRows ?? []).map((r: { asaas_payment_id: string }) => r.asaas_payment_id)).size
      const start = paidRows && paidRows.length > 0 ? new Date(paidRows[0].paid_at as string) : now
      const target = installmentPeriodEnd(start, cycle, Math.max(1, paidCount), (addon.installment_count as number | null) ?? 1)
      newEnd = currentEnd && new Date(currentEnd).getTime() >= target.getTime() ? null : target
    } else {
      newEnd = isInstallment
        ? currentEnd
          ? null
          : fixedPeriodEnd(now, cycle)
        : addonPeriodEnd(payment.dueDate, cycle, currentEnd, now)
    }
    await admin
      .from('addon_subscriptions')
      .update({
        status: 'active',
        ...(newEnd ? { current_period_end: newEnd.toISOString() } : {}),
        updated_at: now.toISOString(),
      })
      .eq('id', addon.id)
    for (const pkg of packages) {
      await admin
        .from('member_package_access')
        .upsert(
          { community_id: addon.community_id, profile_id: addon.profile_id, package: pkg },
          { onConflict: 'community_id,profile_id,package', ignoreDuplicates: true },
        )
    }
    // O Premium inclui o Círcula: mantém a assinatura da comunidade em dia
    // enquanto o Premium estiver pago (não reativa assinatura cancelada).
    if (addon.plan_key === 'premium') {
      // O Premium já inclui todos os conteúdos: cancela as assinaturas avulsas da
      // mesma pessoa para ela não pagar em dobro (o acesso delas segue até o fim
      // do período já pago). Uma falha aqui nunca derruba o pagamento do Premium.
      try {
        const { data: overlap } = await admin
          .from('addon_subscriptions')
          .select('id, asaas_subscription_id')
          .eq('profile_id', addon.profile_id)
          .eq('community_id', addon.community_id)
          .neq('plan_key', 'premium')
          .neq('plan_key', 'carro') // o Carro em Dia é avulso à parte: o Premium não o inclui
          .in('status', ['active', 'past_due', 'pending'])
        for (const other of overlap ?? []) {
          const otherAsaas = other.asaas_subscription_id as string | null
          if (otherAsaas && !otherAsaas.startsWith('__provisioning__')) {
            try {
              await asaasFetch(`/subscriptions/${otherAsaas}`, { method: 'DELETE' })
            } catch (deleteError) {
              console.error('asaas-webhook: falha ao cancelar avulso repetido no Asaas', other.id, deleteError)
              continue
            }
          }
          await admin
            .from('addon_subscriptions')
            .update({ status: 'canceled', updated_at: now.toISOString() })
            .eq('id', other.id)
        }
      } catch (overlapError) {
        console.error('asaas-webhook: falha ao tratar avulsos repetidos do Premium', overlapError)
      }
    }
    if (addon.plan_key === 'premium') await markInviteePremiumPaid(admin, addon.profile_id as string)
    if ((addon.plan_key === 'premium' || addon.includes_base) && newEnd) {
      await admin
        .from('subscriptions')
        .update({
          status: 'active',
          current_period_end: newEnd.toISOString(),
          grace_period_ends_at: null,
        })
        .eq('profile_id', addon.profile_id)
        .eq('community_id', addon.community_id)
        .eq('subject', 'community')
        .neq('status', 'canceled')
    }
    return
  }

  if (OVERDUE_EVENTS.has(event)) {
    if (addon.status === 'active' || addon.status === 'pending') {
      await admin
        .from('addon_subscriptions')
        .update({ status: 'past_due', updated_at: now.toISOString() })
        .eq('id', addon.id)
    }
    return
  }

  if (REFUND_EVENTS.has(event) || CHARGEBACK_EVENTS.has(event)) {
    await admin
      .from('addon_subscriptions')
      .update({ status: 'canceled', updated_at: now.toISOString() })
      .eq('id', addon.id)
    for (const pkg of packages) {
      await admin
        .from('member_package_access')
        .delete()
        .eq('community_id', addon.community_id)
        .eq('profile_id', addon.profile_id)
        .eq('package', pkg)
        .is('granted_by', null) // liberado à mão pela equipe (cortesia): nunca sai sozinho
    }
  }
}

// Processa eventos Asaas cujo externalReference e product_order:<order_id>.
// Nunca toca em subscriptions / payment_charges / billing_plans. Usa somente
// os snapshots ja congelados em product_orders (item 11).
// Desconto de quem convida amigas: cada amiga que entrou pelo convite E PAGOU o
// Premium vale 10% no PRÓXIMO ciclo da assinatura de quem convidou (Círcula ou
// avulso/Premium). Regra do usuário (28/11/2026): só entrar não basta. Quando
// o Asaas cria a cobrança do ciclo (PAYMENT_CREATED, ainda pendente), baixa o valor
// dela em 10% e marca a indicação como usada (uma amiga = um ciclo com desconto).
// À prova de falha: qualquer erro aqui só é registrado e a cobrança segue normal.
const INVITER_DISCOUNT_PERCENT = 10

// A convidada pagou o Premium: registra (uma vez) e avisa quem convidou que o
// próximo ciclo dela vem com 10%. À prova de falha: nunca derruba o pagamento.
async function markInviteePremiumPaid(admin: ReturnType<typeof createClient>, inviteeId: string): Promise<void> {
  try {
    const { data: marked } = await admin
      .from('referrals')
      .update({ invitee_premium_paid_at: new Date().toISOString() })
      .eq('invitee_id', inviteeId)
      .is('invitee_premium_paid_at', null)
      .select('inviter_id')
    const inviterId = marked?.[0]?.inviter_id as string | undefined
    if (!inviterId) return
    await admin.from('notifications').insert({
      profile_id: inviterId,
      type: 'billing',
      title: 'Sua amiga assinou o Premium',
      body: 'Uma amiga que entrou pelo seu convite assinou o Premium. O seu próximo ciclo de pagamento vem com 10% de desconto, automaticamente.',
    })
  } catch (error) {
    console.error('asaas-webhook: erro ao registrar Premium da convidada', (error as Error).message)
  }
}

async function applyInviterReward(
  admin: ReturnType<typeof createClient>,
  payment: AsaasPayment,
): Promise<void> {
  try {
    if (!payment.subscription || payment.status !== 'PENDING' || !(payment.value > 0)) return

    let profileId: string | null = null
    const { data: community } = await admin
      .from('subscriptions')
      .select('profile_id, subject')
      .eq('asaas_subscription_id', payment.subscription)
      .maybeSingle()
    if (community) {
      if (community.subject !== 'community') return
      profileId = community.profile_id as string
    } else {
      const { data: addon } = await admin
        .from('addon_subscriptions')
        .select('profile_id')
        .eq('asaas_subscription_id', payment.subscription)
        .maybeSingle()
      profileId = (addon?.profile_id as string | undefined) ?? null
    }
    if (!profileId) return

    // este pagamento já recebeu o desconto (reentrega do webhook)
    const { data: used } = await admin.from('referrals').select('invitee_id').eq('inviter_reward_payment', payment.id).limit(1)
    if (used && used.length > 0) return

    const { data: pending } = await admin
      .from('referrals')
      .select('invitee_id')
      .eq('inviter_id', profileId)
      .is('inviter_reward_applied_at', null)
      .not('invitee_premium_paid_at', 'is', null)
      .order('created_at', { ascending: true })
      .limit(1)
    const inviteeId = pending?.[0]?.invitee_id as string | undefined
    if (!inviteeId) return

    // reserva a indicação antes de mexer na cobrança (duas entregas ao mesmo tempo não usam duas)
    const { data: claimed } = await admin
      .from('referrals')
      .update({ inviter_reward_applied_at: new Date().toISOString(), inviter_reward_payment: payment.id })
      .eq('invitee_id', inviteeId)
      .is('inviter_reward_applied_at', null)
      .select('invitee_id')
    if (!claimed || claimed.length === 0) return

    const discounted = Math.round(payment.value * (100 - INVITER_DISCOUNT_PERCENT)) / 100
    try {
      await asaasFetch(`/payments/${payment.id}`, { method: 'PUT', body: JSON.stringify({ value: discounted }) })
      await admin.from('notifications').insert({
        profile_id: profileId,
        type: 'billing',
        title: 'Desconto de 10% aplicado',
        body: 'Como você convidou uma amiga para o Círcula, a sua próxima cobrança veio com 10% de desconto.',
      })
    } catch (putError) {
      // não conseguiu baixar o valor: devolve a indicação para tentar no próximo ciclo
      await admin
        .from('referrals')
        .update({ inviter_reward_applied_at: null, inviter_reward_payment: null })
        .eq('invitee_id', inviteeId)
      console.error('asaas-webhook: falha ao aplicar desconto de indicação', (putError as Error).message)
    }
  } catch (error) {
    console.error('asaas-webhook: erro no desconto de indicação', (error as Error).message)
  }
}

// Destaque da capa de um negócio (city_highlights): pagamento confirmado ativa o destaque
// até o fim do ciclo pago; atraso marca past_due (some depois de 3 dias); estorno ou
// chargeback cancelam. Devolve true se o pagamento era de um destaque. Idempotente.
async function handleHighlightEvent(
  admin: ReturnType<typeof createClient>,
  event: string,
  payment: AsaasPayment,
): Promise<boolean> {
  const { data: h } = await admin
    .from('city_highlights')
    .select('id, status, billing_cycle, current_period_end')
    .eq('asaas_subscription_id', payment.subscription as string)
    .maybeSingle()
  if (!h) return false
  const nowIso = new Date().toISOString()

  if (CONFIRMED_EVENTS.has(event)) {
    if (h.status === 'canceled') return true // nunca reabre por evento reentregue
    const end = addonPeriodEnd(payment.dueDate, h.billing_cycle as 'MONTHLY' | 'SEMIANNUALLY' | 'YEARLY', (h.current_period_end as string | null) ?? null)
    await admin
      .from('city_highlights')
      .update({ status: 'active', ...(end ? { current_period_end: end.toISOString() } : {}), atualizado_em: nowIso })
      .eq('id', h.id)
    return true
  }
  if (OVERDUE_EVENTS.has(event)) {
    if (h.status === 'active' || h.status === 'pending') {
      await admin.from('city_highlights').update({ status: 'past_due', atualizado_em: nowIso }).eq('id', h.id)
    }
    return true
  }
  if (REFUND_EVENTS.has(event) || CHARGEBACK_EVENTS.has(event)) {
    await admin.from('city_highlights').update({ status: 'canceled', current_period_end: nowIso, atualizado_em: nowIso }).eq('id', h.id)
  }
  return true
}

async function handleProductOrderEvent(
  admin: Admin,
  event: string,
  payment: AsaasPayment,
  orderId: string,
) {
  const { data: order, error: orderError } = await admin
    .from('product_orders')
    .select(
      'id, product_id, community_id, buyer_profile_id, seller_id, amount_total_cents, ' +
        'split_model_snapshot, circula_amount_cents_snapshot, professional_amount_cents_snapshot, ' +
        'product_type_snapshot, financial_status, status, asaas_payment_id',
    )
    .eq('id', orderId)
    .maybeSingle()

  if (orderError) {
    console.error('asaas-webhook: falha ao buscar product_order', orderId, orderError)
    throw orderError
  }

  if (!order) {
    console.error('asaas-webhook: product_order inexistente para externalReference', orderId)
    return
  }

  // Pagamento orfao: pedido ja vinculado a outro payment.id (decisao 8).
  if (order.asaas_payment_id && order.asaas_payment_id !== payment.id) {
    console.error('asaas-webhook: pagamento orfao ignorado', {
      orderId,
      esperado: order.asaas_payment_id,
      recebido: payment.id,
    })
    return
  }

  const nowIso = new Date().toISOString()
  const valueCents = Math.round(payment.value * 100)
  const netCents = typeof payment.netValue === 'number' ? Math.round(payment.netValue * 100) : null

  // ---- pagamento confirmado / recebido -> concede acesso (decisoes 5 e 10) ----
  if (CONFIRMED_EVENTS.has(event)) {
    if (valueCents !== order.amount_total_cents) {
      console.error('asaas-webhook: divergencia de valor no product_order (decisao 7)', {
        orderId,
        esperado: order.amount_total_cents,
        recebido: valueCents,
      })
      return
    }

    const isReceived = event === 'PAYMENT_RECEIVED'
    const orderUpdate: Record<string, unknown> = {
      financial_status: isReceived ? 'received' : 'confirmed',
      status: 'completed',
      canceled_at: null,
    }
    if (isReceived) orderUpdate.paid_at = nowIso
    if (netCents !== null) {
      orderUpdate.asaas_net_value_cents = netCents
      orderUpdate.asaas_fee_cents = Math.max(0, order.amount_total_cents - netCents)
    }
    if (!order.asaas_payment_id) orderUpdate.asaas_payment_id = payment.id
    if (order.product_type_snapshot === 'physical') orderUpdate.fulfillment_status = 'pending'

    const { error: updError } = await admin
      .from('product_orders')
      .update(orderUpdate)
      .eq('id', order.id)
      .in('financial_status', PRODUCT_ORDER_ADVANCEABLE)

    if (updError) {
      console.error('asaas-webhook: falha ao atualizar product_order (confirmado)', order.id, updError)
      throw updError
    }

    // product_entitlements: ON CONFLICT DO NOTHING (item 10). Um 23505 no indice
    // parcial (product_id, profile_id) significa acesso ativo ja existente.
    const { error: entError } = await admin.from('product_entitlements').upsert(
      {
        order_id: order.id,
        product_id: order.product_id,
        profile_id: order.buyer_profile_id,
        community_id: order.community_id,
        source: 'purchase',
      },
      { onConflict: 'order_id', ignoreDuplicates: true },
    )
    if (entError && entError.code !== '23505') {
      console.error('asaas-webhook: falha ao criar product_entitlement', order.id, entError)
      throw entError
    }

    // product_payouts (sale) — valores efetivos do fluxo, sem recalcular o split (decisoes 2 e 11).
    // native: taxa Asaas absorvida pela Circula -> circula_fee = circula_snapshot - asaas_fee; status 'paid'.
    // ledger: snapshots congelados preservados; taxa Asaas registrada a parte; status 'pending'.
    const asaasFeeCents =
      netCents === null
        ? 0
        : order.split_model_snapshot === 'native'
          ? Math.max(0, order.amount_total_cents - order.professional_amount_cents_snapshot - netCents)
          : Math.max(0, order.amount_total_cents - netCents)

    const circulaFeeCents =
      order.split_model_snapshot === 'native'
        ? Math.max(0, order.circula_amount_cents_snapshot - asaasFeeCents)
        : order.circula_amount_cents_snapshot

    const { error: payoutError } = await admin.from('product_payouts').upsert(
      {
        order_id: order.id,
        community_id: order.community_id,
        professional_id: order.seller_id,
        kind: 'sale',
        split_model: order.split_model_snapshot,
        gross_amount_cents: order.amount_total_cents,
        asaas_fee_cents: asaasFeeCents,
        circula_fee_cents: circulaFeeCents,
        net_amount_cents: order.professional_amount_cents_snapshot,
        status: order.split_model_snapshot === 'native' ? 'paid' : 'pending',
      },
      { onConflict: 'order_id,kind', ignoreDuplicates: true },
    )
    if (payoutError && payoutError.code !== '23505') {
      console.error('asaas-webhook: falha ao criar product_payout (sale)', order.id, payoutError)
      throw payoutError
    }

    return
  }

  // ---- pagamento vencido -> pedido expira, sem acesso ----
  if (OVERDUE_EVENTS.has(event)) {
    const { error } = await admin
      .from('product_orders')
      .update({ financial_status: 'overdue', status: 'expired', canceled_at: nowIso })
      .eq('id', order.id)
      .in('financial_status', PRODUCT_ORDER_ADVANCEABLE)
    if (error) {
      console.error('asaas-webhook: falha ao expirar product_order', order.id, error)
      throw error
    }
    return
  }

  // ---- pagamento removido antes de pago -> pedido cancelado ----
  if (DELETED_EVENTS.has(event)) {
    const { error } = await admin
      .from('product_orders')
      .update({ status: 'canceled', canceled_at: nowIso })
      .eq('id', order.id)
      .in('financial_status', PRODUCT_ORDER_ADVANCEABLE)
    if (error) {
      console.error('asaas-webhook: falha ao cancelar product_order', order.id, error)
      throw error
    }
    return
  }

  // ---- reembolso / chargeback -> revoga acesso + reversal (decisoes 3 e 4) ----
  if (REFUND_EVENTS.has(event) || CHARGEBACK_EVENTS.has(event)) {
    const isChargeback = CHARGEBACK_EVENTS.has(event)
    const newFinancial = isChargeback ? 'chargeback' : 'refunded'
    const revokeReason = isChargeback ? 'chargeback' : 'refund'

    const { error: ordErr } = await admin
      .from('product_orders')
      .update({ financial_status: newFinancial, status: 'refunded', refunded_at: nowIso })
      .eq('id', order.id)
    if (ordErr) {
      console.error('asaas-webhook: falha ao marcar product_order reembolsado', order.id, ordErr)
      throw ordErr
    }

    const { error: revErr } = await admin
      .from('product_entitlements')
      .update({ revoked_at: nowIso, revoke_reason: revokeReason })
      .eq('order_id', order.id)
      .is('revoked_at', null)
    if (revErr) {
      console.error('asaas-webhook: falha ao revogar product_entitlement', order.id, revErr)
      throw revErr
    }

    // reversal espelha a linha de venda; fallback nos snapshots congelados (relatorio item 4 / 12).
    const { data: salePayout } = await admin
      .from('product_payouts')
      .select('split_model, gross_amount_cents, asaas_fee_cents, circula_fee_cents, net_amount_cents')
      .eq('order_id', order.id)
      .eq('kind', 'sale')
      .maybeSingle()

    const { error: revPayoutErr } = await admin.from('product_payouts').upsert(
      {
        order_id: order.id,
        community_id: order.community_id,
        professional_id: order.seller_id,
        kind: 'reversal',
        split_model: salePayout?.split_model ?? order.split_model_snapshot,
        gross_amount_cents: salePayout?.gross_amount_cents ?? order.amount_total_cents,
        asaas_fee_cents: salePayout?.asaas_fee_cents ?? 0,
        circula_fee_cents: salePayout?.circula_fee_cents ?? order.circula_amount_cents_snapshot,
        net_amount_cents: salePayout?.net_amount_cents ?? order.professional_amount_cents_snapshot,
        status: 'reversed',
        reversed_at: nowIso,
      },
      { onConflict: 'order_id,kind', ignoreDuplicates: true },
    )
    if (revPayoutErr && revPayoutErr.code !== '23505') {
      console.error('asaas-webhook: falha ao criar product_payout (reversal)', order.id, revPayoutErr)
      throw revPayoutErr
    }

    return
  }

  console.log('asaas-webhook: evento de produto sem tratamento, ignorado', event, order.id)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  const receivedToken = req.headers.get('asaas-access-token') ?? ''

  if (!WEBHOOK_TOKEN || !timingSafeEqualStrings(receivedToken, WEBHOOK_TOKEN)) {
    return new Response(JSON.stringify({ error: 'Token de webhook inválido.' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  try {
    const payload = await req.json()
    const classified = classifyWebhookPayload(payload)

    if (classified.kind === 'invalid') {
      return new Response(JSON.stringify({ error: 'Payload sem event.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

    // Evento sem `payment` (ex.: SUBSCRIPTION_*): registra, marca como
    // processado e responde 200 para o Asaas não pausar a fila de webhooks.
    if (classified.kind === 'ignore') {
      const { error: ignoreError } = await admin.from('webhook_events').insert({
        asaas_event_id: classified.eventId,
        event_type: classified.event,
        payload: redactPayload(payload),
        processed_at: new Date().toISOString(),
      })
      if (ignoreError && ignoreError.code !== '23505') {
        console.error('asaas-webhook: falha ao registrar evento ignorado', ignoreError)
        throw ignoreError
      }
      console.log('asaas-webhook: evento sem payment ignorado', classified.event)
      return new Response(JSON.stringify({ ok: true, ignored: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const event = classified.event
    const payment = payload.payment as AsaasPayment
    const eventId = (payload.id as string | undefined) ?? `${payment.id}:${event}`

    const { error: insertEventError } = await admin
      .from('webhook_events')
      .insert({ asaas_event_id: eventId, event_type: event, payload: redactPayload(payload), process_status: 'recebido' })

    if (insertEventError) {
      if (insertEventError.code === '23505') {
        // Evento já recebido. Só ignora se JÁ foi processado por completo.
        // Se processed_at está NULL (falha parcial anterior), o retry
        // REPROCESSA — todos os handlers abaixo são idempotentes.
        const { data: prior } = await admin
          .from('webhook_events')
          .select('processed_at')
          .eq('asaas_event_id', eventId)
          .maybeSingle()
        if (prior?.processed_at) {
          return new Response(JSON.stringify({ ok: true, duplicate: true }), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          })
        }
        // segue para reprocessar
      } else {
        console.error('asaas-webhook: falha ao inserir webhook_events', insertEventError)
        throw insertEventError
      }
    }

    // Nova cobrança (circula-checkout, 30/11/2026): contratação em aberto -> assinatura.
    let handledByCheckout = false
    try {
      const { data: evRow } = await admin.from('webhook_events').select('id').eq('asaas_event_id', eventId).maybeSingle()
      handledByCheckout = await handleCheckoutEvent(admin, event, payment as never, evRow?.id as string | undefined)
    } catch (checkoutError) {
      await admin
        .from('webhook_events')
        .update({ process_status: 'falhou', last_error: String((checkoutError as Error).message).slice(0, 500) })
        .eq('asaas_event_id', eventId)
      throw checkoutError
    }

    if (!handledByCheckout && payment.subscription) {
      const { data: subscription, error: subscriptionError } = await admin
        .from('subscriptions')
        .select('*, billing_plans!subscriptions_plan_id_fkey(billing_cycle)')
        .eq('asaas_subscription_id', payment.subscription)
        .maybeSingle()

      if (subscriptionError) {
        console.error('asaas-webhook: falha ao buscar subscription', subscriptionError)
        throw subscriptionError
      }

      if (!subscription) {
        // Assinatura avulsa de conteúdo / Círcula Premium (addon_subscriptions).
        if (!(await handleHighlightEvent(admin, event, payment))) {
          await handleAddonSubscriptionEvent(admin, event, payment)
        }
      } else if (subscription.subject === 'community') {
        // FASE 16.2.4-B — fluxo financeiro próprio da assinatura de comunidade.
        await handleCommunitySubscriptionEvent(admin, event, payment, subscription)
      } else if (subscription) {
        // ===== subject='platform' — mutação atômica via RPC =====
        // process_platform_subscription_payment (migration 20260929120000)
        // encapsula, numa única transação: claim de idempotência em
        // webhook_events (FOR UPDATE), SELECT...FOR UPDATE da subscription,
        // upsert de payment_charges e a transição de subscriptions —
        // incluindo a marcação de processed_at. Regra de negócio
        // (CONFIRMED_EVENTS / REOPENABLE_STATUSES / OVERDUE_EVENTS /
        // base = max(current_period_end, now()) / addCycleMonths)
        // preservada, inalterada, dentro da função SQL.
        const { error: rpcError } = await admin.rpc('process_platform_subscription_payment', {
          p_asaas_event_id: eventId,
          p_event_type: event,
          p_payload: payload,
          p_subscription_id: subscription.id,
          p_asaas_payment_id: payment.id,
          p_payment_status: payment.status,
          p_amount_cents: Math.round(payment.value * 100),
          p_due_date: payment.dueDate,
          p_billing_type: payment.billingType ?? null,
          p_invoice_url: payment.invoiceUrl ?? null,
        })

        if (rpcError) {
          console.error('asaas-webhook: falha ao processar pagamento platform via RPC', rpcError)
          throw rpcError
        }
      }
    }

    // Desconto de quem convida: baixa a cobrança do próximo ciclo em 10%.
    if (event === 'PAYMENT_CREATED') await applyInviterReward(admin, payment)

    // --- Etapa 4.3: ramo de produto (pagamento avulso). Nao afeta assinaturas. ---
    const externalReference = payment.externalReference ?? ''

    // Semestral/anual parcelado no cartão: cobrança única (sem assinatura) ligada a addon_subscriptions.
    if (!handledByCheckout && !payment.subscription && (externalReference.startsWith(ADDON_REF_PREFIX) || payment.installment)) {
      await handleAddonSubscriptionEvent(admin, event, payment)
    }
    if (!payment.subscription && externalReference.startsWith(PRODUCT_ORDER_PREFIX)) {
      await handleProductOrderEvent(
        admin,
        event,
        payment,
        externalReference.slice(PRODUCT_ORDER_PREFIX.length),
      )
    }

    // .is('processed_at', null): no-op seguro quando o ramo platform já
    // marcou processed_at dentro da própria transação da RPC acima —
    // evita sobrescrever redundantemente o timestamp já gravado.
    const { error: processedAtError } = await admin
      .from('webhook_events')
      .update({ processed_at: new Date().toISOString(), process_status: 'processado' })
      .eq('asaas_event_id', eventId)
      .is('processed_at', null)

    if (processedAtError) {
      console.error('asaas-webhook: falha ao marcar processed_at', processedAtError)
      throw processedAtError
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (error) {
    console.error('asaas-webhook: erro não tratado, processed_at não foi marcado', error)
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
