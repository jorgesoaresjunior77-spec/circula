import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import taco from '../data/taco.json'
import {
  ORDEM_TABELA,
  NUTRIENTES,
  MEDIDAS,
  REFEICOES,
  MENSAGEM_SITUACAO,
  buscar,
  campeao,
  elogios,
  fmt,
  gastoEstimado,
  idadeDe,
  lerTaco,
  observacoes,
  porGramas,
  situacao,
} from '../lib/alimentos'
import type { Alimento, Atividade, ItemDiario, Refeicao, Situacao, TacoArquivo } from '../lib/alimentos'

// Calculadora de Alimentos (02/12/2026). Consultar um alimento (tudo o que ele tem, em que ele é
// campeão e, se for o caso, um comentário respeitoso), anotar o dia por refeição e calcular o dia
// com a estimativa do gasto (peso do IMC + altura + idade + atividade). Números da TACO; textos fixos.

const ARQ = taco as unknown as TacoArquivo
const LISTA: Alimento[] = lerTaco(ARQ)

type Aba = 'consultar' | 'dia' | 'historico'

function hojeIso(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function dataBr(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

function BuscaAlimento({ onEscolher, placeholder }: { onEscolher: (a: Alimento) => void; placeholder: string }) {
  const [termo, setTermo] = useState('')
  const achados = useMemo(() => buscar(LISTA, termo), [termo])
  return (
    <div className="calc-busca">
      <input
        type="search"
        value={termo}
        placeholder={placeholder}
        aria-label="Buscar alimento"
        onChange={(e) => setTermo(e.target.value)}
      />
      {termo.trim().length > 0 && (
        <ul className="calc-achados">
          {achados.length === 0 && <li className="home-muted">Não achei. Tente outra palavra, como “arroz” ou “frango”.</li>}
          {achados.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => {
                  onEscolher(a)
                  setTermo('')
                }}
              >
                <span>{a.nome}</span>
                <small>{a.kcal ?? '–'} kcal / 100 g</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function FichaAlimento({ a }: { a: Alimento }) {
  const [gramas, setGramas] = useState(100)
  const camp = useMemo(() => campeao(LISTA, a), [a])
  const obs = observacoes(a)
  return (
    <article className="calc-ficha">
      <h3>{a.nome}</h3>
      <p className="calc-cat">{ARQ.categorias[a.cat - 1]}</p>
      {camp && (
        <div className="calc-campeao">
          <span className="calc-campeao-selo">🏆 Campeão em {NUTRIENTES[camp.nutriente].nome}</span>
          <p>
            Em 100 g, tem {fmt(camp.valor)} {NUTRIENTES[camp.nutriente].unidade} de {NUTRIENTES[camp.nutriente].nome.toLowerCase()} — está entre os{' '}
            {camp.topo}% alimentos da tabela com mais {NUTRIENTES[camp.nutriente].nome.toLowerCase()}. {NUTRIENTES[camp.nutriente].porque}
          </p>
        </div>
      )}
      {obs.map((o) => (
        <p key={o} className="calc-obs">
          💬 {o}
        </p>
      ))}
      <label className="calc-gramas">
        Quantidade (gramas)
        <input type="number" inputMode="decimal" min={1} max={2000} value={gramas} onChange={(e) => setGramas(Math.max(0, Number(e.target.value) || 0))} />
      </label>
      <table className="calc-tabela">
        <thead>
          <tr>
            <th>Nutriente</th>
            <th>Em {fmt(gramas, 0)} g</th>
          </tr>
        </thead>
        <tbody>
          {ORDEM_TABELA.map((n) => (
            <tr key={n} className={camp?.nutriente === n ? 'calc-linha-campea' : undefined}>
              <td>{NUTRIENTES[n].nome}</td>
              <td>{a[n] === null ? '–' : `${fmt(porGramas(a[n], gramas), n === 'kcal' ? 0 : 1)} ${NUTRIENTES[n].unidade}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="calc-fonte">Fonte: TACO — Tabela Brasileira de Composição de Alimentos (NEPA/Unicamp). Valores médios; “–” quando a tabela não traz o dado.</p>
    </article>
  )
}

interface LinhaDiario extends ItemDiario {
  id: string
  meal: Refeicao
  measure: string | null
}

interface Resultado {
  day: string
  kcal: number
  target_kcal: number | null
  status: string | null
}

function NovoItem({ refeicao, dia, onSalvo, onFechar }: { refeicao: Refeicao; dia: string; onSalvo: () => void; onFechar: () => void }) {
  const [alim, setAlim] = useState<Alimento | null>(null)
  const [medida, setMedida] = useState('g')
  const [qtd, setQtd] = useState('100')
  const [erro, setErro] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const m = MEDIDAS.find((x) => x.key === medida) ?? MEDIDAS[0]
  const n = Number(qtd.replace(',', '.')) || 0
  const gramas = Math.round(n * m.gramas * 10) / 10

  async function salvar(ev: FormEvent) {
    ev.preventDefault()
    if (!alim || gramas <= 0) return
    setBusy(true)
    const { error } = await supabase.from('food_diary').insert({
      day: dia,
      meal: refeicao,
      food_id: alim.id,
      food_name: alim.nome,
      measure: medida === 'g' ? null : `${fmt(n)} × ${m.nome.toLowerCase()}`,
      grams: gramas,
      kcal: Math.round(porGramas(alim.kcal, gramas) * 10) / 10,
      protein: Math.round(porGramas(alim.protein, gramas) * 10) / 10,
      carbs: Math.round(porGramas(alim.carbohydrates, gramas) * 10) / 10,
      fat: Math.round(porGramas(alim.lipids, gramas) * 10) / 10,
      fiber: Math.round(porGramas(alim.dietaryFiber, gramas) * 10) / 10,
    })
    setBusy(false)
    if (error) {
      setErro('Não foi possível anotar. Tente de novo.')
      return
    }
    onSalvo()
  }

  return (
    <form className="calc-novo" onSubmit={salvar}>
      {!alim ? (
        <BuscaAlimento placeholder="O que você comeu? Ex.: arroz, banana, ovo" onEscolher={setAlim} />
      ) : (
        <>
          <p className="calc-novo-nome">
            <strong>{alim.nome}</strong>{' '}
            <button type="button" className="calc-link" onClick={() => setAlim(null)}>
              trocar
            </button>
          </p>
          <div className="calc-novo-qtd">
            <label>
              Quantidade
              <input type="text" inputMode="decimal" value={qtd} onChange={(e) => setQtd(e.target.value)} />
            </label>
            <label>
              Medida
              <select
                value={medida}
                onChange={(e) => {
                  setMedida(e.target.value)
                  if (e.target.value !== 'g' && qtd === '100') setQtd('1')
                }}
              >
                {MEDIDAS.map((x) => (
                  <option key={x.key} value={x.key}>
                    {x.nome}
                    {x.key === 'g' ? '' : ` (~${x.gramas} g)`}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="calc-novo-total">
            ≈ {fmt(gramas)} g · {fmt(porGramas(alim.kcal, gramas), 0)} kcal
          </p>
        </>
      )}
      {erro && (
        <p className="auth-error" role="alert">
          {erro}
        </p>
      )}
      <div className="calc-novo-acoes">
        <button type="button" className="calc-btn-sec" onClick={onFechar}>
          Cancelar
        </button>
        <button type="submit" className="calc-btn" disabled={!alim || gramas <= 0 || busy}>
          {busy ? 'Anotando…' : 'Anotar'}
        </button>
      </div>
    </form>
  )
}

export function CalculadoraAlimentosPage() {
  const [aba, setAba] = useState<Aba>('consultar')
  const [escolhido, setEscolhido] = useState<Alimento | null>(null)
  const [dia, setDia] = useState(hojeIso())
  const [itens, setItens] = useState<LinhaDiario[] | null>(null)
  const [abrindo, setAbrindo] = useState<Refeicao | null>(null)
  const [perfil, setPerfil] = useState<{ id: string; altura: number | null; atividade: Atividade | null; idade: number | null; peso: number | null } | null>(null)
  const [resultado, setResultado] = useState<{ kcal: number; alvo: number | null; sit: Situacao | null; extras: string[]; prot: number; carb: number; gord: number; fibra: number } | null>(null)
  const [historico, setHistorico] = useState<Resultado[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [pedirDados, setPedirDados] = useState(false)
  const [formAltura, setFormAltura] = useState('')
  const [formPeso, setFormPeso] = useState('')
  const [formAtiv, setFormAtiv] = useState<Atividade>('pouca')

  const carregarDia = useCallback(async () => {
    const { data, error } = await supabase
      .from('food_diary')
      .select('id, meal, food_id, food_name, measure, grams, kcal, protein, carbs, fat, fiber')
      .eq('day', dia)
      .order('created_at', { ascending: true })
    if (error) setErro('Não foi possível abrir o seu dia. Tente de novo.')
    setItens((data ?? []) as LinhaDiario[])
    setResultado(null)
  }, [dia])

  useEffect(() => {
    void carregarDia()
  }, [carregarDia])

  useEffect(() => {
    void (async () => {
      const { data: auth } = await supabase.auth.getUser()
      const id = auth.user?.id
      if (!id) return
      const [p, w] = await Promise.all([
        supabase.from('profiles').select('altura_cm, atividade, birth_date').eq('id', id).maybeSingle(),
        supabase.from('weight_entries').select('weight_kg').order('measured_on', { ascending: false }).limit(1).maybeSingle(),
      ])
      const pd = p.data as { altura_cm: number | null; atividade: Atividade | null; birth_date: string | null } | null
      setPerfil({
        id,
        altura: pd?.altura_cm ?? null,
        atividade: pd?.atividade ?? null,
        idade: idadeDe(pd?.birth_date),
        peso: (w.data as { weight_kg: number } | null)?.weight_kg ? Number((w.data as { weight_kg: number }).weight_kg) : null,
      })
    })()
  }, [])

  useEffect(() => {
    if (aba !== 'historico') return
    void (async () => {
      const { data } = await supabase.from('food_day_results').select('day, kcal, target_kcal, status').order('day', { ascending: false }).limit(60)
      setHistorico((data ?? []) as Resultado[])
    })()
  }, [aba])

  async function apagarItem(id: string) {
    await supabase.from('food_diary').delete().eq('id', id)
    await carregarDia()
  }

  async function calcular() {
    if (!itens || !perfil) return
    if (!perfil.altura || !perfil.peso) {
      setFormAltura(perfil.altura ? String(perfil.altura) : '')
      setFormPeso(perfil.peso ? String(perfil.peso).replace('.', ',') : '')
      setFormAtiv(perfil.atividade ?? 'pouca')
      setPedirDados(true)
      return
    }
    const soma = (k: keyof ItemDiario) => itens.reduce((s, i) => s + Number(i[k]), 0)
    const kcal = soma('kcal')
    const alvo = gastoEstimado(perfil.peso, perfil.altura, perfil.idade ?? 40, perfil.atividade ?? 'pouca')
    const sit = itens.length > 0 ? situacao(kcal, alvo) : null
    const extras = elogios(itens, LISTA)
    const r = { kcal, alvo, sit, extras, prot: soma('protein'), carb: soma('carbs'), gord: soma('fat'), fibra: soma('fiber') }
    setResultado(r)
    const { error } = await supabase.from('food_day_results').upsert(
      { day: dia, kcal: Math.round(kcal), target_kcal: alvo, protein: Math.round(r.prot), carbs: Math.round(r.carb), fat: Math.round(r.gord), fiber: Math.round(r.fibra), status: sit, calculated_at: new Date().toISOString() },
      { onConflict: 'profile_id,day' },
    )
    if (error) setErro('O cálculo apareceu, mas não foi possível guardar no histórico.')
  }

  async function salvarDados(ev: FormEvent) {
    ev.preventDefault()
    if (!perfil) return
    const altura = Math.round(Number(formAltura.replace(',', '.')))
    const peso = Number(formPeso.replace(',', '.'))
    if (!(altura >= 100 && altura <= 230) || !(peso >= 20 && peso <= 400)) {
      setErro('Confira a altura (em centímetros, ex.: 162) e o peso (em quilos, ex.: 68,5).')
      return
    }
    setErro(null)
    const [a, w] = await Promise.all([
      supabase.from('profiles').update({ altura_cm: altura, atividade: formAtiv }).eq('id', perfil.id),
      peso !== perfil.peso ? supabase.from('weight_entries').upsert({ weight_kg: peso, measured_on: hojeIso() }, { onConflict: 'profile_id,measured_on' }) : Promise.resolve({ error: null }),
    ])
    if (a.error || w.error) {
      setErro('Não foi possível guardar os seus dados. Tente de novo.')
      return
    }
    setPerfil({ ...perfil, altura, peso, atividade: formAtiv })
    setPedirDados(false)
  }

  const totalKcal = (itens ?? []).reduce((s, i) => s + Number(i.kcal), 0)

  return (
    <section className="calc-page">
      <h2 className="calc-titulo">Calculadora de Alimentos</h2>

      <div className="calc-abas" role="tablist" aria-label="Calculadora de Alimentos">
        {(
          [
            ['consultar', 'Consultar alimento'],
            ['dia', 'Meu dia'],
            ['historico', 'Histórico'],
          ] as const
        ).map(([k, t]) => (
          <button key={k} type="button" role="tab" aria-selected={aba === k} className={`calc-aba${aba === k ? ' calc-aba--on' : ''}`} onClick={() => setAba(k)}>
            {t}
          </button>
        ))}
      </div>

      {erro && (
        <p className="auth-error" role="alert">
          {erro}
        </p>
      )}

      {aba === 'consultar' && (
        <>
          <p className="calc-intro">Digite um alimento e veja tudo o que ele tem, e em que ele é campeão.</p>
          <BuscaAlimento placeholder="Ex.: couve, feijão, banana, ovo…" onEscolher={setEscolhido} />
          {escolhido && <FichaAlimento key={escolhido.id} a={escolhido} />}
        </>
      )}

      {aba === 'dia' && (
        <>
          <div className="calc-dia-topo">
            <label>
              Dia
              <input type="date" value={dia} max={hojeIso()} onChange={(e) => setDia(e.target.value || hojeIso())} />
            </label>
            <strong>{fmt(totalKcal, 0)} kcal anotadas</strong>
          </div>

          {REFEICOES.map((r) => {
            const daRefeicao = (itens ?? []).filter((i) => i.meal === r.key)
            const sub = daRefeicao.reduce((s, i) => s + Number(i.kcal), 0)
            return (
              <div key={r.key} className="calc-refeicao">
                <div className="calc-refeicao-head">
                  <h3>
                    {r.emoji} {r.nome}
                  </h3>
                  {sub > 0 && <span>{fmt(sub, 0)} kcal</span>}
                </div>
                {daRefeicao.length > 0 && (
                  <ul className="calc-itens">
                    {daRefeicao.map((i) => (
                      <li key={i.id}>
                        <span>
                          {i.food_name}
                          <small>
                            {i.measure ? `${i.measure} · ` : ''}
                            {fmt(Number(i.grams))} g · {fmt(Number(i.kcal), 0)} kcal
                          </small>
                        </span>
                        <button type="button" className="calc-link" onClick={() => void apagarItem(i.id)} aria-label={`Tirar ${i.food_name}`}>
                          Tirar
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {abrindo === r.key ? (
                  <NovoItem
                    refeicao={r.key}
                    dia={dia}
                    onFechar={() => setAbrindo(null)}
                    onSalvo={() => {
                      setAbrindo(null)
                      void carregarDia()
                    }}
                  />
                ) : (
                  <button type="button" className="calc-btn-sec calc-add" onClick={() => setAbrindo(r.key)}>
                    + Anotar alimento
                  </button>
                )}
              </div>
            )
          })}

          <button type="button" className="calc-btn calc-calcular" onClick={() => void calcular()} disabled={!itens || itens.length === 0}>
            Calcular meu dia
          </button>

          {pedirDados && (
            <form className="calc-dados" onSubmit={salvarDados}>
              <h3>Para calcular, preciso de alguns dados</h3>
              <p className="home-muted">Eles ficam guardados só para você. O peso entra também na sua evolução do IMC.</p>
              <label>
                Altura (cm)
                <input type="text" inputMode="numeric" value={formAltura} placeholder="Ex.: 162" onChange={(e) => setFormAltura(e.target.value)} />
              </label>
              <label>
                Peso (kg)
                <input type="text" inputMode="decimal" value={formPeso} placeholder="Ex.: 68,5" onChange={(e) => setFormPeso(e.target.value)} />
              </label>
              <label>
                Quanto você se movimenta?
                <select value={formAtiv} onChange={(e) => setFormAtiv(e.target.value as Atividade)}>
                  <option value="pouca">Pouco (quase não faço exercício)</option>
                  <option value="media">Médio (exercício 2 a 3 vezes por semana)</option>
                  <option value="muita">Bastante (exercício quase todo dia)</option>
                </select>
              </label>
              <button type="submit" className="calc-btn">
                Guardar meus dados
              </button>
            </form>
          )}

          {resultado && (
            <div className="calc-resultado" role="status">
              <div className="calc-resultado-numeros">
                <div>
                  <span>Você comeu</span>
                  <strong>{fmt(resultado.kcal, 0)} kcal</strong>
                </div>
                {resultado.alvo && (
                  <div>
                    <span>Seu corpo gasta cerca de</span>
                    <strong>{fmt(resultado.alvo, 0)} kcal</strong>
                  </div>
                )}
              </div>
              <p className="calc-macros">
                Proteínas {fmt(resultado.prot, 0)} g · Carboidratos {fmt(resultado.carb, 0)} g · Gorduras {fmt(resultado.gord, 0)} g · Fibras {fmt(resultado.fibra, 0)} g
              </p>
              {resultado.sit && (
                <>
                  <h3>{MENSAGEM_SITUACAO[resultado.sit].titulo}</h3>
                  <p>{MENSAGEM_SITUACAO[resultado.sit].texto}</p>
                </>
              )}
              {resultado.extras.map((e) => (
                <p key={e} className="calc-elogio">
                  {e}
                </p>
              ))}
              <p className="calc-fonte">
                Usei {fmt(perfil?.peso ?? 0)} kg e {perfil?.altura} cm (do seu IMC).{' '}
                <button
                  type="button"
                  className="calc-link"
                  onClick={() => {
                    setFormAltura(perfil?.altura ? String(perfil.altura) : '')
                    setFormPeso(perfil?.peso ? String(perfil.peso).replace('.', ',') : '')
                    setFormAtiv(perfil?.atividade ?? 'pouca')
                    setPedirDados(true)
                  }}
                >
                  Mudar meus dados
                </button>{' '}
                O gasto do dia é uma estimativa (peso, altura, idade e quanto você se movimenta) e as medidas caseiras são aproximadas. Não é uma
                orientação nutricional: para um plano feito para você, fale com a nutricionista.
              </p>
            </div>
          )}
        </>
      )}

      {aba === 'historico' && (
        <>
          {historico === null ? (
            <p className="home-muted">Carregando…</p>
          ) : historico.length === 0 ? (
            <p className="home-muted">Quando você tocar em Calcular meu dia, o resultado aparece aqui.</p>
          ) : (
            <ul className="calc-historico">
              {historico.map((h) => {
                const sit = h.status as Situacao | null
                return (
                  <li key={h.day}>
                    <button
                      type="button"
                      onClick={() => {
                        setDia(h.day)
                        setAba('dia')
                      }}
                    >
                      <span>
                        <strong>{dataBr(h.day)}</strong>
                        <small>{sit ? MENSAGEM_SITUACAO[sit].titulo : ''}</small>
                      </span>
                      <span className="calc-hist-kcal">
                        {fmt(Number(h.kcal), 0)}
                        {h.target_kcal ? ` / ${fmt(Number(h.target_kcal), 0)}` : ''} kcal
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
