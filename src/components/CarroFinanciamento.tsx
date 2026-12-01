import { useState } from 'react'
import { reaisParaCentavos, simularPrice, taxaAnual } from '../lib/financiamento'
import { maskReais } from '../lib/moneyMask'

// Carro em Dia → Financiamento: valor do carro, entrada, valor financiado (calculado), parcelas e juros.
// Conta da Tabela Price, feita no aparelho. É uma simulação: a proposta real vem do banco ou da loja.

const BRL = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export function CarroFinanciamento({ onOpenCity }: { onOpenCity: () => void }) {
  const [total, setTotal] = useState('')
  const [entrada, setEntrada] = useState('')
  const [parcelas, setParcelas] = useState('48')
  const [taxa, setTaxa] = useState('1,49')

  const totalC = reaisParaCentavos(total)
  const entradaC = reaisParaCentavos(entrada) ?? 0
  const n = Number(parcelas)
  const t = Number(taxa.replace(',', '.'))
  const financiado = totalC !== null ? totalC - entradaC : null
  const sim = totalC !== null ? simularPrice(totalC, entradaC, n, t) : null
  const entradaMaior = totalC !== null && entradaC >= totalC

  return (
    <div className="fipe fin-sim">
      <p className="home-muted">Simule o financiamento: preencha o valor do carro, a entrada, o número de parcelas e a taxa de juros ao mês.</p>

      <label className="fin-campo">
        <span>Valor total do carro (R$)</span>
        <input inputMode="decimal" value={total} onChange={(e) => setTotal(maskReais(e.target.value))} placeholder="Ex.: 85.000,00" />
      </label>
      <label className="fin-campo">
        <span>Entrada (R$)</span>
        <input inputMode="decimal" value={entrada} onChange={(e) => setEntrada(maskReais(e.target.value))} placeholder="Ex.: 25.000,00" />
      </label>
      <div className="fin-sim-financiado">
        <span>Valor financiado</span>
        <strong>{financiado !== null && financiado > 0 ? BRL(financiado) : '—'}</strong>
      </div>
      <div className="fin-sim-row">
        <label className="fin-campo">
          <span>Número de parcelas</span>
          <select value={parcelas} onChange={(e) => setParcelas(e.target.value)}>
            {[12, 18, 24, 30, 36, 42, 48, 54, 60, 72].map((p) => (
              <option key={p} value={p}>
                {p}x
              </option>
            ))}
          </select>
        </label>
        <label className="fin-campo">
          <span>Juros ao mês (%)</span>
          <input inputMode="decimal" value={taxa} onChange={(e) => setTaxa(e.target.value)} placeholder="Ex.: 1,49" />
        </label>
      </div>

      {entradaMaior && <p className="auth-error">A entrada é igual ou maior que o valor do carro: não há o que financiar.</p>}

      {sim && (
        <article className="fipe-result" aria-live="polite">
          <p className="fipe-result-label">Parcela estimada</p>
          <p className="fipe-result-valor">
            {n}x de {BRL(sim.parcelaCentavos)}
          </p>
          <dl className="fin-sim-resumo">
            <div>
              <dt>Valor financiado</dt>
              <dd>{BRL(sim.financiadoCentavos)}</dd>
            </div>
            <div>
              <dt>Total pago nas parcelas</dt>
              <dd>{BRL(sim.totalPagoCentavos)}</dd>
            </div>
            <div>
              <dt>Total de juros</dt>
              <dd>{BRL(sim.jurosCentavos)}</dd>
            </div>
            <div>
              <dt>Custo do carro (entrada + parcelas)</dt>
              <dd>{BRL(entradaC + sim.totalPagoCentavos)}</dd>
            </div>
            <div>
              <dt>Taxa ao ano</dt>
              <dd>{taxaAnual(t).toFixed(2).replace('.', ',')}%</dd>
            </div>
          </dl>
        </article>
      )}

      <div className="fin-sim-nota" role="note">
        <p>
          Esta é uma simulação pela Tabela Price, para você ter uma ideia. A parcela de verdade pode mudar com o seguro, o IOF, as
          tarifas e o seu perfil de crédito (o chamado CET, Custo Efetivo Total).
        </p>
        <p>
          Para uma proposta real, procure o <strong>banco em que você confia</strong> ou as <strong>concessionárias e lojas de
          carros seminovos</strong> indicadas na Minha cidade.
        </p>
        <button type="button" className="water-primary" onClick={onOpenCity}>
          Ver concessionárias e lojas na Minha cidade
        </button>
      </div>
    </div>
  )
}
