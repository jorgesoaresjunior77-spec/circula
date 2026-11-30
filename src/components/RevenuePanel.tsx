import { useState } from 'react'
import { useProfessionalRevenue } from '../hooks/useProfessionalRevenue'
import { AddonRevenueBlock } from './AddonRevenueBlock'
import type { BillingCycle, PayoutKind, PayoutStatus, RevenuePeriod, RevenueRow } from '../types/billing'

// FASE P1-A — aba "Recebimentos" do painel da Professional.
// FASE P1-D — passa a mostrar também vendas de produto da Loja, lado a
// lado com assinatura (via useProfessionalRevenue). Somente leitura. Não
// faz nenhuma chamada ao Asaas; não expõe walletId/credencial.

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const money = (cents: number) => BRL.format(cents / 100)

const DATE_FMT = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
const fmtDate = (iso: string) => DATE_FMT.format(new Date(iso))

const PERIOD_OPTIONS: { label: string; value: RevenuePeriod }[] = [
  { label: '30 dias', value: '30d' },
  { label: '90 dias', value: '90d' },
  { label: 'Este ano', value: 'year' },
  { label: 'Todo o período', value: 'all' },
]

const CYCLE_LABEL: Record<BillingCycle, string> = {
  MONTHLY: 'Mensal',
  SEMIANNUALLY: 'Semestral',
  YEARLY: 'Anual',
}

function statusLabel(kind: PayoutKind, status: PayoutStatus): { text: string; tone: string } {
  if (kind === 'reversal') return { text: 'Revertido', tone: 'revenue-badge--reversed' }
  if (status === 'paid') return { text: 'Pago', tone: 'revenue-badge--paid' }
  if (status === 'pending') return { text: 'Pendente', tone: 'revenue-badge--pending' }
  return { text: status, tone: '' }
}

function originLabel(row: RevenueRow): string {
  if (row.source === 'product') {
    return `Produto · ${row.productTitle ?? 'produto removido'}`
  }
  const cycle = (row.billingCycle && CYCLE_LABEL[row.billingCycle]) || 'Assinatura'
  return `Assinatura · ${cycle} · ${row.subscriptionId?.slice(0, 8) ?? '—'}`
}

/** Texto do extrato para mandar pelo WhatsApp (só primeiro nome da cliente). */
function extratoTexto(communityName: string, periodLabel: string, rows: RevenueRow[], total: { pago: number; repassar: number; circula: number }) {
  const linhas = rows.slice(0, 40).map((r) => {
    const nome = (r.memberName ?? '—').split(' ')[0]
    const origem = r.source === 'product' ? `Produto ${r.productTitle ?? ''}`.trim() : `Assinatura ${(r.billingCycle && CYCLE_LABEL[r.billingCycle]) || ''}`.trim()
    return `• ${fmtDate(r.createdAt)} · ${nome} · ${origem} · ${money(r.netAmountCents)} (${statusLabel(r.kind, r.status).text})`
  })
  return [
    `*Extrato do Círcula · ${communityName}*`,
    `Período: ${periodLabel}`,
    '',
    `Você recebeu: ${money(total.pago)}`,
    `A repassar: ${money(total.repassar)}`,
    `Foi para o Círcula: ${money(total.circula)}`,
    '',
    ...(linhas.length ? ['*Recebimentos*', ...linhas] : ['Nenhum recebimento neste período.']),
    rows.length > 40 ? `… e mais ${rows.length - 40} recebimentos (veja no Painel).` : '',
  ]
    .filter((l, i, a) => !(l === '' && a[i - 1] === ''))
    .join(String.fromCharCode(10))
}

function ComoFunciona() {
  return (
    <details className="revenue-explain" open>
      <summary>Como funcionam os seus recebimentos</summary>
      <ol className="revenue-explain-steps">
        <li>
          <strong>A membro paga</strong> a assinatura ou um produto pelo app. Quem cobra é o <strong>Asaas</strong>, o banco
          digital que o Círcula usa (Pix, boleto ou cartão).
        </li>
        <li>
          <strong>O Asaas confirma o pagamento</strong> e desconta a taxa dele. O que sobra é o valor <em>líquido</em>.
        </li>
        <li>
          <strong>O líquido é dividido</strong>: uma parte é do Círcula (a porcentagem combinada) e o resto é seu.
        </li>
        <li>
          <strong>O seu valor cai na sua conta</strong> do Asaas. Quando aparece “Pendente”, o pagamento já foi confirmado,
          mas a transferência ainda não aconteceu.
        </li>
      </ol>
      <dl className="revenue-glossary">
        <div>
          <dt>Bruto</dt>
          <dd>o valor que a membro pagou.</dd>
        </div>
        <div>
          <dt>Taxa Asaas</dt>
          <dd>o custo do banco para receber o pagamento.</dd>
        </div>
        <div>
          <dt>Líquido</dt>
          <dd>bruto menos a taxa do Asaas.</dd>
        </div>
        <div>
          <dt>% Círcula / Círcula</dt>
          <dd>a parte da plataforma, em porcentagem e em reais.</dd>
        </div>
        <div>
          <dt>Você</dt>
          <dd>o que é seu, já sem a taxa e sem a parte do Círcula.</dd>
        </div>
        <div>
          <dt>Pago · Pendente · Revertido</dt>
          <dd>já transferido · confirmado, aguardando transferência · devolvido (estorno ou cancelamento).</dd>
        </div>
      </dl>
    </details>
  )
}

interface RevenuePanelProps {
  communityId: string
  communityName: string
}

export function RevenuePanel({ communityId, communityName }: RevenuePanelProps) {
  const { rows, summary, loading, error, period, setPeriod } = useProfessionalRevenue(communityId)
  const [zap, setZap] = useState('')
  const zapDigits = zap.replace(/[^0-9]/g, '')
  const zapOk = zapDigits.length === 0 || zapDigits.length === 10 || zapDigits.length === 11 || zapDigits.length === 13

  function enviarExtrato() {
    const periodLabel = PERIOD_OPTIONS.find((o) => o.value === period)?.label ?? ''
    const texto = extratoTexto(communityName, periodLabel, rows, {
      pago: summary.professionalPaidCents,
      repassar: summary.professionalPendingCents,
      circula: summary.circulaPaidCents,
    })
    const numero = zapDigits.length === 0 ? '' : zapDigits.length === 13 ? zapDigits : `55${zapDigits}`
    window.open(`https://wa.me/${numero}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener,noreferrer')
  }

  return (
    <section className="revenue-panel">
      <p className="section-label">Recebimentos da comunidade</p>
      <ComoFunciona />

      <div className="metrics-period">
        {PERIOD_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`metrics-period-button${
              period === option.value ? ' metrics-period-button--active' : ''
            }`}
            onClick={() => setPeriod(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>

      {loading && <p>Carregando recebimentos...</p>}

      {!loading && error && <p className="auth-error">{error}</p>}

      {!loading && !error && (
        <>
          <div className="metrics-stats revenue-stats">
            <div className="metric-tile">
              <p className="metric-tile-value">{money(summary.professionalPaidCents)}</p>
              <p className="metric-tile-label">Você recebeu</p>
            </div>
            <div className="metric-tile">
              <p className="metric-tile-value">{money(summary.professionalPendingCents)}</p>
              <p className="metric-tile-label">A repassar</p>
            </div>
            <div className="metric-tile">
              <p className="metric-tile-value">{money(summary.circulaPaidCents)}</p>
              <p className="metric-tile-label">Foi para o Círcula</p>
            </div>
            <div className="metric-tile">
              <p className="metric-tile-value">{summary.paidCount}</p>
              <p className="metric-tile-label">Recebimentos pagos</p>
            </div>
          </div>

          {summary.lastPayout && (
            <p className="revenue-last">
              Último recebimento: <strong>{fmtDate(summary.lastPayout.createdAt)}</strong> —{' '}
              {money(summary.lastPayout.netAmountCents)} (
              {statusLabel(summary.lastPayout.kind, summary.lastPayout.status).text.toLowerCase()}).
            </p>
          )}

          {rows.length === 0 ? (
            <p className="revenue-empty">
              Ainda não há recebimentos neste período. Eles aparecem aqui quando um pagamento de
              assinatura ou de um produto da Loja de <strong>{communityName}</strong> é confirmado
              pela Asaas.
            </p>
          ) : (
            <div className="revenue-table-wrap">
              <table className="revenue-table">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Cliente</th>
                    <th>Origem</th>
                    <th className="revenue-num">Bruto</th>
                    <th className="revenue-num">Taxa Asaas</th>
                    <th className="revenue-num">Líquido</th>
                    <th className="revenue-num">% Círcula</th>
                    <th className="revenue-num">Círcula</th>
                    <th className="revenue-num">Você</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const badge = statusLabel(r.kind, r.status)
                    return (
                      <tr key={r.id}>
                        <td data-label="Data">{fmtDate(r.createdAt)}</td>
                        <td data-label="Cliente">{r.memberName ?? '—'}</td>
                        <td data-label="Origem">{originLabel(r)}</td>
                        <td data-label="Bruto" className="revenue-num">
                          {money(r.grossCents)}
                        </td>
                        <td data-label="Taxa Asaas" className="revenue-num">
                          {money(r.asaasFeeCents)}
                        </td>
                        <td data-label="Líquido" className="revenue-num">
                          {money(r.netValueCents)}
                        </td>
                        <td data-label="% Círcula" className="revenue-num">
                          {r.circulaPercent != null ? `${r.circulaPercent}%` : '—'}
                        </td>
                        <td data-label="Círcula" className="revenue-num">
                          {money(r.circulaFeeCents)}
                        </td>
                        <td data-label="Você" className="revenue-num">
                          {money(r.netAmountCents)}
                        </td>
                        <td data-label="Status">
                          <span className={`revenue-badge ${badge.tone}`}>{badge.text}</span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="revenue-zap">
            <p className="revenue-zap-title">Enviar o extrato pelo WhatsApp</p>
            <p className="home-muted">
              Manda um resumo deste período (totais e cada recebimento). Deixe o número em branco para escolher o contato no
              WhatsApp, ou coloque o seu número, ou o da sua contadora.
            </p>
            <div className="revenue-zap-row">
              <input
                type="tel"
                inputMode="tel"
                placeholder="(51) 99999-9999 (opcional)"
                value={zap}
                onChange={(e) => setZap(e.target.value)}
                aria-label="WhatsApp que vai receber o extrato"
                aria-invalid={!zapOk}
              />
              <button type="button" className="invite-whatsapp-send" onClick={enviarExtrato} disabled={!zapOk}>
                Enviar extrato
              </button>
            </div>
            {!zapOk && <p className="auth-error">Número inválido: use o DDD e o número.</p>}
          </div>

          {summary.pendingCount > 0 && (
            <p className="revenue-hint">
              "A repassar" = recebimentos no modelo ledger, ainda não transferidos automaticamente
              pela Asaas.
            </p>
          )}
        </>
      )}
      <AddonRevenueBlock communityId={communityId} />
    </section>
  )
}
