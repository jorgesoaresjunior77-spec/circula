import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { asaasFetch } from '../_shared/asaas.ts'
import { CHECKOUT_REF_PREFIX, getOrCreateAsaasCustomer, loadPricing, todayBrasilia } from '../_shared/billingData.ts'
import { PricingError, quote, validInstallments } from '../_shared/pricing.ts'
import type { PaymentMethod, PeriodMonths, PlanFamily } from '../_shared/pricing.ts'

// =====================================================================================================
// circula-checkout (30/11/2026): contratação do Círcula Básico (com ou sem avulsos) ou do Premium.
//   • o preço vem SÓ das tabelas plan_prices / plan_discounts / addon_catalog (pricing.ts), nunca do app;
//   • cria uma "contratação em aberto" (subscription_checkouts); a assinatura só muda quando o Asaas
//     confirma o pagamento (asaas-webhook → checkoutWebhook.ts);
//   • Pix e boleto: cobrança única à vista (POST /v3/payments, billingType PIX ou BOLETO);
//   • cartão mensal: assinatura recorrente (POST /v3/subscriptions, cycle MONTHLY);
//   • cartão 6 ou 12 meses: UMA compra parcelada em até 6x ou 12x (POST /v3/payments com installmentCount
//     e totalValue). O cartão é digitado na fatura do Asaas (o app nunca recebe dados do cartão); o token
//     volta no aviso do pagamento e é guardado só no servidor, para a renovação.
//   • uma contratação em aberto por pessoa e comunidade: pedir de novo igual devolve a mesma fatura;
//     pedir diferente cancela a anterior no Asaas antes de criar a nova (sem cobrança duplicada).
// Ambiente: asaasFetch só aceita chave de SANDBOX (ver _shared/asaas.ts).
// =====================================================================================================

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

const ACTIVE_PAID = new Set(['active', 'past_due'])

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
    const communityId = body.community_id
    const plan = body.plan as PlanFamily
    const months = Number(body.months) as PeriodMonths
    const method = body.method as PaymentMethod
    const addons = Array.isArray(body.addons) ? (body.addons as unknown[]).filter((x): x is string => typeof x === 'string') : []
    if (typeof communityId !== 'string' || !UUID_RE.test(communityId)) return json(400, { error: 'Comunidade inválida.', code: 'INVALID_COMMUNITY_ID' })
    if (plan !== 'basico' && plan !== 'premium') return json(400, { error: 'Plano inválido.', code: 'INVALID_PLAN' })

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

    const { data: membership } = await admin
      .from('community_members')
      .select('status')
      .eq('community_id', communityId)
      .eq('profile_id', user.id)
      .maybeSingle()
    if (!membership || (membership.status !== 'active' && membership.status !== 'blocked')) {
      return json(403, { error: 'Você precisa ter a entrada aprovada nesta comunidade.', code: 'NOT_ACTIVE_MEMBER' })
    }
    const { data: billing } = await admin.from('billing_customer_data').select('document_number').eq('profile_id', user.id).maybeSingle()
    if (!billing) return json(400, { error: 'Cadastre o seu CPF antes de assinar.', code: 'MISSING_BILLING_DATA' })

    // A assinatura da pessoa nesta comunidade (criada no cadastro, com o trial). Uma só por pessoa e comunidade.
    const { data: sub } = await admin
      .from('subscriptions')
      .select('id, status, plan_family, period_months, current_period_end, auto_renew')
      .eq('subject', 'community')
      .eq('profile_id', user.id)
      .eq('community_id', communityId)
      .maybeSingle()
    if (!sub) return json(404, { error: 'Não encontramos a sua assinatura. Recarregue a página.', code: 'NO_SUBSCRIPTION' })
    // Já tem um plano pago e em dia: não deixa contratar outro por cima (evita assinatura ativa duplicada).
    if (ACTIVE_PAID.has(sub.status as string) && sub.plan_family && sub.current_period_end && Date.parse(sub.current_period_end as string) > Date.now()) {
      return json(409, {
        error: 'Você já tem um plano ativo. Para trocar, cancele a renovação e contrate o novo quando o período atual terminar.',
        code: 'ALREADY_ACTIVE',
      })
    }

    // Preço: só das tabelas.
    let q
    try {
      q = quote(await loadPricing(admin), { plan, months, method, addons })
    } catch (e) {
      if (e instanceof PricingError) return json(400, { error: e.message, code: e.code })
      throw e
    }
    const installments = method === 'cartao' && months > 1 ? Number(body.installments ?? months) : 1
    if (!validInstallments(q, installments)) return json(400, { error: 'Número de parcelas inválido.', code: 'INVALID_INSTALLMENTS' })
    const addonCodes = q.lines.filter((l) => l.kind === 'avulso').map((l) => l.code).sort()

    // Contratação em aberto: igual → mesma fatura; diferente → cancela a antiga no Asaas.
    const { data: open } = await admin
      .from('subscription_checkouts')
      .select('*')
      .eq('profile_id', user.id)
      .eq('community_id', communityId)
      .eq('status', 'aberto')
      .maybeSingle()
    if (open) {
      const same =
        open.plan_family === plan &&
        open.period_months === months &&
        open.payment_method === method &&
        open.installment_count === installments &&
        open.total_cents === q.total_cents &&
        [...(open.addon_codes as string[])].sort().join(',') === addonCodes.join(',')
      if (same && open.invoice_url) return json(200, { checkoutId: open.id, invoiceUrl: open.invoice_url, reused: true })
      try {
        if (open.asaas_subscription_id) await asaasFetch(`/subscriptions/${open.asaas_subscription_id}`, { method: 'DELETE' })
        else if (open.asaas_installment_id) await asaasFetch(`/installments/${open.asaas_installment_id}`, { method: 'DELETE' })
        else if (open.asaas_payment_id) await asaasFetch(`/payments/${open.asaas_payment_id}`, { method: 'DELETE' })
      } catch (err) {
        console.error('circula-checkout: não cancelou a contratação anterior', open.id, (err as Error).message)
        return json(502, { error: 'Não foi possível trocar a contratação agora. Tente de novo em instantes.', code: 'ASAAS_FAILED' })
      }
      await admin.from('subscription_checkouts').update({ status: 'cancelado' }).eq('id', open.id).eq('status', 'aberto')
    }

    const customerId = await getOrCreateAsaasCustomer(admin, user.id, billing.document_number as string)

    const { data: row, error: rowError } = await admin
      .from('subscription_checkouts')
      .insert({
        profile_id: user.id,
        community_id: communityId,
        subscription_id: sub.id,
        kind: 'nova',
        plan_family: plan,
        period_months: months,
        payment_method: method,
        installment_count: installments,
        addon_codes: addonCodes,
        breakdown: q,
        total_cents: q.total_cents,
      })
      .select('id')
      .single()
    if (rowError || !row) {
      console.error('circula-checkout: falha ao gravar a contratação', rowError?.code)
      return json(409, { error: 'Já existe uma contratação em andamento. Recarregue a página.', code: 'CHECKOUT_CONFLICT' })
    }

    const ref = `${CHECKOUT_REF_PREFIX}${row.id}`
    const nomes = q.lines.map((l) => l.name).join(', ')
    const periodo = months === 1 ? 'mensal' : months === 6 ? '6 meses' : '12 meses'
    const description = `Círcula — ${nomes} (${periodo})`.slice(0, 500)
    const value = q.total_cents / 100
    try {
      let patch: Record<string, unknown> = {}
      if (method === 'cartao' && months === 1) {
        // Cartão mensal: assinatura recorrente, um débito por mês.
        const s = await asaasFetch('/subscriptions', {
          method: 'POST',
          body: JSON.stringify({ customer: customerId, billingType: 'CREDIT_CARD', value, cycle: 'MONTHLY', nextDueDate: todayBrasilia(), description, externalReference: ref }),
        })
        const pay = await asaasFetch(`/payments?subscription=${s.id}&limit=1`).catch(() => null)
        patch = { asaas_subscription_id: s.id, invoice_url: pay?.data?.[0]?.invoiceUrl ?? null }
      } else if (method === 'cartao') {
        // Cartão 6 ou 12 meses: UMA compra parcelada (o valor total vai para o limite do cartão).
        const p = await asaasFetch('/payments', {
          method: 'POST',
          body: JSON.stringify({
            customer: customerId,
            billingType: 'CREDIT_CARD',
            installmentCount: installments,
            totalValue: value,
            dueDate: todayBrasilia(),
            description,
            externalReference: ref,
          }),
        })
        patch = { asaas_payment_id: p.id, asaas_installment_id: p.installment ?? null, invoice_url: p.invoiceUrl ?? null }
      } else {
        // Pix ou boleto: à vista, uma cobrança só.
        const p = await asaasFetch('/payments', {
          method: 'POST',
          body: JSON.stringify({
            customer: customerId,
            billingType: method === 'pix' ? 'PIX' : 'BOLETO',
            value,
            dueDate: todayBrasilia(method === 'boleto' ? 3 : 1),
            description,
            externalReference: ref,
          }),
        })
        patch = { asaas_payment_id: p.id, invoice_url: p.invoiceUrl ?? null }
      }
      await admin.from('subscription_checkouts').update(patch).eq('id', row.id)
      return json(200, { checkoutId: row.id, invoiceUrl: patch.invoice_url ?? null, total_cents: q.total_cents, installments, reused: false })
    } catch (err) {
      await admin.from('subscription_checkouts').update({ status: 'falhou' }).eq('id', row.id)
      console.error('circula-checkout: Asaas falhou', (err as Error).message.slice(0, 300))
      return json(502, { error: 'Não foi possível criar a cobrança agora. Tente de novo em instantes.', code: 'ASAAS_FAILED' })
    }
  } catch (error) {
    console.error('circula-checkout: erro inesperado', (error as Error).message)
    return json(500, { error: 'Erro inesperado.' })
  }
})
