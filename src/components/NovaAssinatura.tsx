import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { maskDocument } from '../lib/billingDocument'
import { useSubscription } from '../hooks/useSubscription'
import { PricingError, quote, withinRegretWindow } from '../../supabase/functions/_shared/pricing'
import type { AddonRow, PaymentMethod, PeriodMonths, PlanDiscountRow, PlanFamily, PlanPriceRow, Quote } from '../../supabase/functions/_shared/pricing'
import type { DocumentType } from '../types/billing'
import type { PlanCycle } from '../lib/plansCatalog'
import { RoboInsiste } from './RoboPlanos'

// =====================================================================================================
// Contratação do Círcula (nova cobrança, 30/11/2026). Uma tela só para o Básico (com ou sem avulsos) e o
// Premium. Os preços vêm das tabelas do banco e são calculados com o MESMO módulo do servidor (pricing.ts):
// o que aparece aqui é o que o Asaas cobra. Quem cobra é a função circula-checkout.
//   • Pix e boleto: à vista. • Cartão: mensal recorrente; 6 ou 12 meses parcelado em até 6x ou 12x sem juros,
//     com o cartão digitado na página do Asaas (o Círcula nunca recebe os dados do cartão).
// Quem já tem plano vê a situação e pode cancelar a renovação (acesso até o fim do período pago) ou, até 7
// dias da contratação, desistir com reembolso integral (direito de arrependimento).
// =====================================================================================================

const BRL = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const PERIODS: { m: PeriodMonths; label: string }[] = [
  { m: 12, label: 'Anual' },
  { m: 6, label: 'Semestral' },
  { m: 1, label: 'Mensal' },
]
const CYCLE_OF: Record<PeriodMonths, PlanCycle> = { 1: 'monthly', 6: 'semiannual', 12: 'annual' }
const MONTHS_OF: Record<PlanCycle, PeriodMonths> = { monthly: 1, semiannual: 6, annual: 12 }
const METHODS: { k: PaymentMethod; label: string }[] = [
  { k: 'cartao', label: 'Cartão' },
  { k: 'pix', label: 'Pix' },
  { k: 'boleto', label: 'Boleto' },
]

interface Props {
  communityId: string | null
  initialPlan?: PlanFamily
  initialAddons?: string[]
  /** Fatura aberta: a página passa a esperar a confirmação do pagamento. */
  onCheckoutStarted?: () => void
  /** Página de exemplo para a profissional: mostra os preços, sem contratar. */
  viewOnly?: boolean
}

interface SubRow {
  id: string
  status: string
  plan_family: PlanFamily | null
  period_months: number | null
  payment_method: PaymentMethod | null
  current_period_end: string | null
  auto_renew: boolean | null
  contracted_at: string | null
}

export function NovaAssinatura({ communityId, initialPlan = 'basico', initialAddons = [], onCheckoutStarted, viewOnly = false }: Props) {
  const [data, setData] = useState<{ prices: PlanPriceRow[]; discounts: PlanDiscountRow[]; addons: AddonRow[] } | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [plan, setPlan] = useState<PlanFamily>(initialPlan)
  const [months, setMonths] = useState<PeriodMonths>(12)
  const [method, setMethod] = useState<PaymentMethod>('cartao')
  const [installments, setInstallments] = useState<number>(12)
  const [addons, setAddons] = useState<string[]>(initialAddons)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [docType, setDocType] = useState<DocumentType>('CPF')
  const [docNumber, setDocNumber] = useState('')
  const [reason, setReason] = useState('')
  const [confirm, setConfirm] = useState<null | 'arrependimento' | 'cancelar_renovacao'>(null)
  const { hasBillingCustomerData, saveBillingCustomerData, subscription, refresh } = useSubscription({
    subject: 'community',
    communityId: communityId ?? undefined,
  })
  const sub = subscription as unknown as SubRow | null

  useEffect(() => {
    let cancel = false
    void Promise.all([
      supabase.from('plan_prices').select('plan_family, monthly_price_cents, valid_from, valid_to, active'),
      supabase.from('plan_discounts').select('plan_family, period_months, payment_method, percent, valid_from, valid_to, active, is_placeholder'),
      supabase.from('addon_catalog').select('code, name, monthly_price_cents, active').order('sort'),
    ]).then(([p, d, a]) => {
      if (cancel) return
      if (p.error || d.error || a.error) return setLoadError('Não foi possível carregar os preços agora. Tente de novo.')
      setData({ prices: (p.data ?? []) as PlanPriceRow[], discounts: (d.data ?? []) as PlanDiscountRow[], addons: (a.data ?? []) as AddonRow[] })
    })
    return () => {
      cancel = true
    }
  }, [])

  // parcelas: cartão no semestral/anual vai até o número de meses
  const maxInst = method === 'cartao' ? months : 1
  const inst = Math.min(installments, maxInst)

  const q: Quote | null = useMemo(() => {
    if (!data) return null
    try {
      return quote(data, { plan, months, method, addons: plan === 'basico' ? addons : [] })
    } catch (e) {
      if (e instanceof PricingError) return null
      throw e
    }
  }, [data, plan, months, method, addons])

  const porPeriodo: Record<PlanCycle, number> | null = useMemo(() => {
    if (!data) return null
    try {
      const t = (m: PeriodMonths) => quote(data, { plan, months: m, method, addons: plan === 'basico' ? addons : [] }).total_cents
      return { monthly: t(1), semiannual: t(6), annual: t(12) }
    } catch {
      return null
    }
  }, [data, plan, method, addons])
  const escolherPeriodo = (m: PeriodMonths) => {
    setMonths(m)
    setInstallments(m)
  }

  const temPlano = !!sub?.plan_family && (sub.status === 'active' || sub.status === 'past_due')
  const noArrependimento = temPlano && !!sub?.contracted_at && withinRegretWindow(sub.contracted_at)

  async function assinar() {
    if (!communityId) return
    setBusy(true)
    setMsg(null)
    const { data: r, error } = await supabase.functions.invoke('circula-checkout', {
      body: { community_id: communityId, plan, months, method, addons: plan === 'basico' ? addons : [], installments: inst },
    })
    setBusy(false)
    if (error || !r?.invoiceUrl) {
      let text = 'Não foi possível abrir a cobrança agora. Tente de novo.'
      try {
        const ctx = (error as { context?: Response } | null)?.context
        const j = ctx ? await ctx.json() : null
        if (j?.error) text = j.error
      } catch {
        /* mantém a mensagem padrão */
      }
      return setMsg({ ok: false, text })
    }
    window.open(r.invoiceUrl as string, '_blank', 'noopener,noreferrer')
    setMsg({ ok: true, text: 'A cobrança abriu em outra aba. Assim que o pagamento for confirmado, o seu plano fica ativo aqui.' })
    onCheckoutStarted?.()
  }

  async function cancelar(action: 'arrependimento' | 'cancelar_renovacao') {
    if (!communityId) return
    setBusy(true)
    setMsg(null)
    const { data: r, error } = await supabase.functions.invoke('circula-cancel', { body: { community_id: communityId, action, reason: reason.trim() || null } })
    setBusy(false)
    setConfirm(null)
    if (error || !r?.ok) {
      let text = 'Não foi possível cancelar agora. Tente de novo.'
      try {
        const ctx = (error as { context?: Response } | null)?.context
        const j = ctx ? await ctx.json() : null
        if (j?.error) text = j.error
      } catch {
        /* mantém a mensagem padrão */
      }
      return setMsg({ ok: false, text })
    }
    await refresh?.()
    setMsg({
      ok: true,
      text:
        action === 'arrependimento'
          ? 'Pronto: a contratação foi cancelada e o reembolso integral foi pedido ao Asaas. No cartão, o estorno pode levar alguns dias para aparecer na fatura.'
          : 'Pronto: a renovação foi cancelada. O seu acesso continua até o fim do período já pago.',
    })
  }

  async function salvarDoc(e: FormEvent) {
    e.preventDefault()
    const { error } = await saveBillingCustomerData(docType, docNumber)
    setMsg(error ? { ok: false, text: error } : { ok: true, text: 'CPF salvo.' })
  }

  if (loadError) return <p className="auth-error">{loadError}</p>
  if (!data) return <p className="home-muted">Carregando os preços…</p>

  return (
    <div className="nova-assinatura">
      {temPlano && sub && (
        <section className="na-atual" aria-label="O seu plano">
          <p className="na-atual-titulo">
            Seu plano: <strong>{sub.plan_family === 'premium' ? 'Círcula Premium' : 'Círcula Básico'}</strong> ·{' '}
            {sub.period_months === 12 ? 'anual' : sub.period_months === 6 ? 'semestral' : 'mensal'}
          </p>
          {sub.current_period_end && (
            <p className="home-muted">
              Acesso garantido até {new Date(sub.current_period_end).toLocaleDateString('pt-BR')}.{' '}
              {sub.auto_renew ? 'Renova sozinho, com aviso antes.' : 'A renovação está cancelada.'}
            </p>
          )}
          <label className="fin-campo">
            <span>Motivo (opcional)</span>
            <input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="Conte o motivo, se quiser" />
          </label>
          <div className="na-acoes">
            {sub.auto_renew && (
              <button type="button" className="water-link" disabled={busy} onClick={() => setConfirm('cancelar_renovacao')}>
                Cancelar a renovação
              </button>
            )}
            {noArrependimento && (
              <button type="button" className="agenda-danger" disabled={busy} onClick={() => setConfirm('arrependimento')}>
                Desistir da compra (reembolso integral, até 7 dias)
              </button>
            )}
          </div>
          {confirm && (
            <div className="na-confirma" role="alertdialog" aria-label="Confirmar">
              <p>
                {confirm === 'arrependimento'
                  ? 'Cancelar a contratação e pedir o reembolso integral? O acesso do plano termina agora.'
                  : 'Cancelar a renovação? Não há reembolso proporcional: você continua com acesso até o fim do período já pago.'}
              </p>
              <button type="button" className="water-primary" disabled={busy} onClick={() => void cancelar(confirm)}>
                {busy ? 'Cancelando…' : 'Sim, cancelar'}
              </button>
              <button type="button" className="water-link" onClick={() => setConfirm(null)}>
                Voltar
              </button>
            </div>
          )}
        </section>
      )}

      {!temPlano && (
        <>
          <div className="na-grupo" role="radiogroup" aria-label="Plano">
            {(['basico', 'premium'] as PlanFamily[]).map((p) => (
              <button key={p} type="button" role="radio" aria-checked={plan === p} className={`schedule-type${plan === p ? ' schedule-type--on' : ''}`} onClick={() => setPlan(p)}>
                {p === 'premium' ? 'Premium (tudo liberado)' : 'Básico'}
              </button>
            ))}
          </div>
          <div className="na-grupo" role="radiogroup" aria-label="Período">
            {PERIODS.map((p) => (
              <button
                key={p.m}
                type="button"
                role="radio"
                aria-checked={months === p.m}
                className={`schedule-type${months === p.m ? ' schedule-type--on' : ''}`}
                onClick={() => escolherPeriodo(p.m)}
              >
                {p.label}
                {p.m === 12 && <small className="addon-cycle-best"> · Melhor escolha agora</small>}
              </button>
            ))}
          </div>
          <div className="na-grupo" role="radiogroup" aria-label="Forma de pagamento">
            {METHODS.map((m) => (
              <button key={m.k} type="button" role="radio" aria-checked={method === m.k} className={`schedule-type${method === m.k ? ' schedule-type--on' : ''}`} onClick={() => setMethod(m.k)}>
                {m.label}
              </button>
            ))}
          </div>

          {porPeriodo && <RoboInsiste cycle={CYCLE_OF[months]} prices={porPeriodo} onPick={(c) => escolherPeriodo(MONTHS_OF[c])} />}

          {plan === 'basico' && (
            <details className="na-avulsos" open={addons.length > 0}>
              <summary>Adicionar conteúdos avulsos ao Básico ({addons.length})</summary>
              <ul>
                {data.addons
                  .filter((a) => a.active)
                  .map((a) => (
                    <li key={a.code}>
                      <label className="ml-check">
                        <input
                          type="checkbox"
                          checked={addons.includes(a.code)}
                          onChange={(e) => setAddons((list) => (e.target.checked ? [...list, a.code] : list.filter((c) => c !== a.code)))}
                        />
                        <span>
                          {a.name} <small>· {BRL(a.monthly_price_cents)} por mês</small>
                        </span>
                      </label>
                    </li>
                  ))}
              </ul>
            </details>
          )}

          {method === 'cartao' && months > 1 && (
            <label className="fin-campo">
              <span>Parcelas no cartão (sem juros)</span>
              <select value={inst} onChange={(e) => setInstallments(Number(e.target.value))}>
                {Array.from({ length: maxInst }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n === 1 ? 'À vista no cartão' : `${n}x`} {q ? `de ${BRL(Math.floor(q.total_cents / n))}` : ''}
                  </option>
                ))}
              </select>
            </label>
          )}

          {q && (
            <section className="na-resumo" aria-live="polite">
              <ul>
                {q.lines.map((l) => (
                  <li key={l.code}>
                    <span>
                      {l.name}
                      {l.discount_percent > 0 && <small> · {l.discount_percent}% de desconto no período</small>}
                    </span>
                    <strong>{BRL(l.total_cents)}</strong>
                  </li>
                ))}
                {q.method_discount_cents > 0 && (
                  <li>
                    <span>Desconto {method === 'pix' ? 'do Pix' : 'do boleto'} ({q.method_discount_percent}%)</span>
                    <strong>− {BRL(q.method_discount_cents)}</strong>
                  </li>
                )}
              </ul>
              <p className="na-total">
                Total {months === 1 ? 'por mês' : `dos ${months} meses`}: <strong>{BRL(q.total_cents)}</strong>
              </p>
              <p className="home-muted na-como">
                {method === 'cartao' && months === 1 && 'Cobrança no cartão todo mês, até você cancelar.'}
                {method === 'cartao' && months > 1 &&
                  (inst > 1
                    ? `Uma compra parcelada em ${inst}x de ${BRL(Math.floor(q.total_cents / inst))}, sem juros. O valor total usa o limite do cartão.`
                    : 'Uma compra à vista no cartão.')}
                {method !== 'cartao' && `${method === 'pix' ? 'Pix' : 'Boleto'} à vista.`}
                {months > 1 && ' Antes de renovar, avisamos no sino; você pode cancelar a renovação quando quiser.'}
              </p>
            </section>
          )}

          {viewOnly ? (
            <p className="home-muted">Esta é a página que a membro vê. Você não precisa assinar.</p>
          ) : hasBillingCustomerData === false ? (
            <form onSubmit={(e) => void salvarDoc(e)} className="question-form">
              <label htmlFor="na-doc-type">Tipo de documento</label>
              <select id="na-doc-type" value={docType} onChange={(e) => setDocType(e.target.value as DocumentType)}>
                <option value="CPF">CPF</option>
                <option value="CNPJ">CNPJ</option>
              </select>
              <label htmlFor="na-doc">{docType}</label>
              <input id="na-doc" inputMode="numeric" value={docNumber} onChange={(e) => setDocNumber(maskDocument(docType, e.target.value))} required />
              <button type="submit" className="water-primary">
                Salvar e continuar
              </button>
            </form>
          ) : (
            <button type="button" className="water-primary water-primary--big" disabled={busy || !q || !communityId} onClick={() => void assinar()}>
              {busy ? 'Abrindo a cobrança…' : `Assinar ${months === 12 ? 'anual' : months === 6 ? 'semestral' : 'mensal'} · ${q ? BRL(q.total_cents) : ''}`}
            </button>
          )}
          <p className="home-muted na-rodape">
            Até 7 dias da contratação, você pode desistir e receber o valor de volta. Depois disso, cancelar a renovação mantém o acesso até o fim do
            período pago, sem reembolso proporcional.
          </p>
        </>
      )}

      {msg && <p className={msg.ok ? 'auth-success' : 'auth-error'}>{msg.text}</p>}
    </div>
  )
}
