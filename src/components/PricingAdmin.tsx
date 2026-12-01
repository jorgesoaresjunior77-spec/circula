import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { maskReais } from '../lib/moneyMask'

// Painel Master → Preços e cobrança (30/11/2026). Edita as tabelas que o Círcula usa para cobrar:
// plan_prices (preço mensal com vigência), plan_discounts (desconto por plano, período e forma de pagamento)
// e addon_catalog (avulsos), além de billing_settings (aviso de renovação, arrependimento, trial e a chave
// de antecipação). Só o master edita (RLS). Os descontos iniciais estão marcados como PLACEHOLDER.

interface Price {
  id: string
  plan_family: string
  monthly_price_cents: number
  valid_from: string
  valid_to: string | null
  active: boolean
  note: string | null
}
interface Discount {
  id: string
  plan_family: string
  period_months: number
  payment_method: string
  percent: number
  is_placeholder: boolean
  active: boolean
}
interface Addon {
  code: string
  name: string
  description: string | null
  monthly_price_cents: number
  active: boolean
}
interface Settings {
  renewal_notice_days: number
  regret_days: number
  trial_days: number
  anticipation_enabled: boolean
}

const reais = (c: number) => (c / 100).toFixed(2).replace('.', ',')
const centavos = (t: string) => Math.round(Number(t.replace(/\./g, '').replace(',', '.')) * 100)
const data = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : 'sem fim')
const FAMILIA: Record<string, string> = { basico: 'Básico', premium: 'Premium', avulso: 'Avulsos' }
const FORMA: Record<string, string> = { qualquer: 'Qualquer forma', pix: 'Pix', boleto: 'Boleto', cartao: 'Cartão' }

export function PricingAdmin() {
  const [prices, setPrices] = useState<Price[]>([])
  const [discounts, setDiscounts] = useState<Discount[]>([])
  const [addons, setAddons] = useState<Addon[]>([])
  const [settings, setSettings] = useState<Settings | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [novo, setNovo] = useState({ plan_family: 'premium', valor: '', inicio: '' })

  const load = useCallback(async () => {
    const [p, d, a, s] = await Promise.all([
      supabase.from('plan_prices').select('*').order('plan_family').order('valid_from'),
      supabase.from('plan_discounts').select('*').eq('active', true).order('plan_family').order('period_months').order('payment_method'),
      supabase.from('addon_catalog').select('code, name, description, monthly_price_cents, active').order('sort'),
      supabase.from('billing_settings').select('renewal_notice_days, regret_days, trial_days, anticipation_enabled').eq('id', 1).maybeSingle(),
    ])
    setPrices((p.data ?? []) as Price[])
    setDiscounts((d.data ?? []) as Discount[])
    setAddons((a.data ?? []) as Addon[])
    setSettings((s.data ?? null) as Settings | null)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const done = (error: { message: string } | null, ok = 'Salvo.') => {
    setMsg(error ? { ok: false, text: `Não foi possível salvar: ${error.message}` } : { ok: true, text: ok })
    if (!error) void load()
  }

  async function salvarDesconto(d: Discount, percent: number) {
    const { error } = await supabase.from('plan_discounts').update({ percent, is_placeholder: false, updated_at: new Date().toISOString() }).eq('id', d.id)
    done(error)
  }
  async function salvarAvulso(a: Addon, patch: Partial<Addon>) {
    const { error } = await supabase.from('addon_catalog').update({ ...patch, updated_at: new Date().toISOString() }).eq('code', a.code)
    done(error)
  }
  async function salvarConfig(patch: Partial<Settings>) {
    const { error } = await supabase.from('billing_settings').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', 1)
    done(error)
  }
  // novo preço com vigência: fecha o preço aberto do mesmo plano na data de início do novo
  async function novoPreco() {
    const cents = centavos(novo.valor)
    if (!(cents > 0) || !novo.inicio) return setMsg({ ok: false, text: 'Informe o valor e a data de início.' })
    const inicio = new Date(novo.inicio).toISOString()
    const aberto = prices.find((p) => p.plan_family === novo.plan_family && p.active && !p.valid_to && Date.parse(p.valid_from) < Date.parse(inicio))
    if (aberto) {
      const { error } = await supabase.from('plan_prices').update({ valid_to: inicio }).eq('id', aberto.id)
      if (error) return done(error)
    }
    const { error } = await supabase.from('plan_prices').insert({ plan_family: novo.plan_family, monthly_price_cents: cents, valid_from: inicio })
    done(error, 'Novo preço salvo. Ele passa a valer na data de início, sozinho.')
    if (!error) setNovo({ plan_family: novo.plan_family, valor: '', inicio: '' })
  }

  return (
    <div className="preco-admin">
      <h4>Preços mensais com vigência</h4>
      <p className="home-muted">O preço muda sozinho na data de início. Contratos já pagos não mudam; a renovação usa o preço do dia.</p>
      <table>
        <thead>
          <tr>
            <th>Plano</th>
            <th>R$ por mês</th>
            <th>De</th>
            <th>Até</th>
          </tr>
        </thead>
        <tbody>
          {prices.map((p) => (
            <tr key={p.id}>
              <td>{FAMILIA[p.plan_family]}</td>
              <td>{reais(p.monthly_price_cents)}</td>
              <td>{data(p.valid_from)}</td>
              <td>{data(p.valid_to)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="fin-sim-row">
        <label className="fin-campo">
          <span>Plano</span>
          <select value={novo.plan_family} onChange={(e) => setNovo({ ...novo, plan_family: e.target.value })}>
            <option value="basico">Básico</option>
            <option value="premium">Premium</option>
          </select>
        </label>
        <label className="fin-campo">
          <span>Novo valor (R$ por mês)</span>
          <input type="text" inputMode="decimal" value={novo.valor} onChange={(e) => setNovo({ ...novo, valor: maskReais(e.target.value) })} placeholder="59,90" />
        </label>
      </div>
      <label className="fin-campo">
        <span>Começa a valer em</span>
        <input type="datetime-local" value={novo.inicio} onChange={(e) => setNovo({ ...novo, inicio: e.target.value })} />
      </label>
      <button type="button" className="water-primary" onClick={() => void novoPreco()}>
        Agendar novo preço
      </button>

      <h4>Descontos</h4>
      <p className="home-muted">
        Desconto do período (6 ou 12 meses) e desconto adicional por Pix ou boleto. Os marcados com <span className="preco-tag">PLACEHOLDER</span> ainda são
        valores de exemplo: ao salvar, a marca sai.
      </p>
      <table>
        <thead>
          <tr>
            <th>Plano</th>
            <th>Período</th>
            <th>Forma</th>
            <th>%</th>
          </tr>
        </thead>
        <tbody>
          {discounts.map((d) => (
            <tr key={d.id}>
              <td>{FAMILIA[d.plan_family]}</td>
              <td>{d.period_months === 1 ? 'Mensal' : `${d.period_months} meses`}</td>
              <td>
                {FORMA[d.payment_method]} {d.is_placeholder && <span className="preco-tag">PLACEHOLDER</span>}
              </td>
              <td>
                <input
                  type="number"
                  min={0}
                  max={90}
                  step={0.5}
                  defaultValue={Number(d.percent)}
                  onBlur={(e) => {
                    const v = Number(e.target.value)
                    if (v !== Number(d.percent) && v >= 0 && v < 100) void salvarDesconto(d, v)
                  }}
                  aria-label={`Desconto ${FAMILIA[d.plan_family]} ${d.period_months} meses ${FORMA[d.payment_method]}`}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h4>Avulsos</h4>
      <table>
        <thead>
          <tr>
            <th>Avulso</th>
            <th>R$ por mês</th>
            <th>Ativo</th>
          </tr>
        </thead>
        <tbody>
          {addons.map((a) => (
            <tr key={a.code}>
              <td>{a.name}</td>
              <td>
                <input
                  type="text"
                  inputMode="decimal"
                  defaultValue={reais(a.monthly_price_cents)}
                  onChange={(e) => {
                    e.target.value = maskReais(e.target.value)
                  }}
                  onBlur={(e) => {
                    const c = centavos(e.target.value)
                    if (c > 0 && c !== a.monthly_price_cents) void salvarAvulso(a, { monthly_price_cents: c })
                  }}
                  aria-label={`Preço de ${a.name}`}
                />
              </td>
              <td>
                <input type="checkbox" checked={a.active} onChange={(e) => void salvarAvulso(a, { active: e.target.checked })} aria-label={`${a.name} ativo`} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {settings && (
        <>
          <h4>Configurações</h4>
          <label className="fin-campo">
            <span>Aviso antes da renovação (7 a 15 dias)</span>
            <input
              type="number"
              min={7}
              max={15}
              defaultValue={settings.renewal_notice_days}
              onBlur={(e) => {
                const v = Number(e.target.value)
                if (v >= 7 && v <= 15 && v !== settings.renewal_notice_days) void salvarConfig({ renewal_notice_days: v })
              }}
            />
          </label>
          <label className="fin-campo">
            <span>Prazo de arrependimento (dias)</span>
            <input
              type="number"
              min={7}
              max={30}
              defaultValue={settings.regret_days}
              onBlur={(e) => {
                const v = Number(e.target.value)
                if (v >= 7 && v <= 30 && v !== settings.regret_days) void salvarConfig({ regret_days: v })
              }}
            />
          </label>
          <label className="fin-campo">
            <span>Dias de teste grátis</span>
            <input
              type="number"
              min={1}
              max={60}
              defaultValue={settings.trial_days}
              onBlur={(e) => {
                const v = Number(e.target.value)
                if (v >= 1 && v <= 60 && v !== settings.trial_days) void salvarConfig({ trial_days: v })
              }}
            />
          </label>
          <label className="decor-check">
            <input type="checkbox" checked={settings.anticipation_enabled} onChange={(e) => void salvarConfig({ anticipation_enabled: e.target.checked })} /> Antecipação
            de recebíveis (reservado para o futuro: ligar aqui ainda não antecipa nada)
          </label>
        </>
      )}
      {msg && <p className={msg.ok ? 'auth-success' : 'auth-error'}>{msg.text}</p>}
    </div>
  )
}
