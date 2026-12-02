import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import {
  FASE_EXPLICA,
  FASE_NOME,
  HUMORES,
  MESES_CURTOS,
  SEMANA_CURTA,
  SINTOMAS,
  dataParaIso,
  diasEntre,
  faseDaData,
  fraseCentral,
  isoParaData,
  mensagemDoCiclo,
  ordenar,
  resumir,
  somarDias,
} from '../lib/ciclo'
import type { Fase, LogDoDia, MensagemCiclo, Periodo } from '../lib/ciclo'

// Tabelinha de Menstruação (02/12/2026). Inspirada no visual de referência enviado pela usuária
// (anel de dias, faixa da semana com ondas e as fases embaixo), em português e nas cores do Círcula.
// Só a própria mulher vê os registros (RLS). Tudo é estimativa — avisado na tela.

const COR: Record<Fase, string> = {
  menstruacao: '#c4645c',
  folicular: '#d9a45e',
  ovulacao: '#86a98a',
  lutea: '#a98196',
}

function hojeIso(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function dataCurta(iso: string): string {
  const d = isoParaData(iso)
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

interface DiaLog {
  flow: 'leve' | 'medio' | 'intenso' | null
  symptoms: string[]
  mood: string | null
}

const LOG_VAZIO: DiaLog = { flow: null, symptoms: [], mood: null }

/** O anel: um ponto por dia do ciclo, colorido pela fase; hoje com um contorno. */
function Anel({ ciclo, duracao, diaHoje, children }: { ciclo: number; duracao: number; diaHoje: number | null; children: ReactNode }) {
  const R = 132
  const C = 160
  const pontos = Array.from({ length: ciclo }, (_, i) => {
    const dia = i + 1
    // começa embaixo (como a referência) e anda no sentido horário
    const ang = Math.PI / 2 + (i / ciclo) * Math.PI * 2
    const x = C + R * Math.cos(ang)
    const y = C + R * Math.sin(ang)
    const ov = ciclo - 14
    const fase: Fase = dia <= duracao ? 'menstruacao' : dia >= ov - 2 && dia <= ov + 1 ? 'ovulacao' : dia < ov - 2 ? 'folicular' : 'lutea'
    return { dia, x, y, fase }
  })
  const hojeNoAnel = diaHoje !== null ? ((diaHoje - 1) % ciclo) + 1 : null
  return (
    <div className="tab-anel">
      <svg viewBox="0 0 320 320" aria-hidden="true">
        {pontos.map((p) => {
          const passado = hojeNoAnel !== null && p.dia < hojeNoAnel
          const ehHoje = p.dia === hojeNoAnel
          const cor = COR[p.fase]
          return (
            <g key={p.dia} opacity={passado ? 0.55 : 1}>
              {ehHoje && <circle cx={p.x} cy={p.y} r="15" fill="none" stroke="#3d2c24" strokeWidth="2.2" />}
              {p.fase === 'lutea' ? (
                // lua crescente
                <path
                  d={`M ${p.x + 5} ${p.y - 8} a 9 9 0 1 0 0 16 a 7 7 0 1 1 0 -16 Z`}
                  fill={cor}
                />
              ) : (
                <circle cx={p.x} cy={p.y} r={p.fase === 'ovulacao' ? 9 : 8} fill={cor} />
              )}
              {p.fase === 'ovulacao' && <circle cx={p.x} cy={p.y} r="13" fill={cor} opacity="0.25" />}
            </g>
          )
        })}
      </svg>
      <div className="tab-anel-centro">{children}</div>
    </div>
  )
}

/** Faixa de dias com as ondas das fases e a linha de hoje. */
function Faixa({ hoje, resumo }: { hoje: string; resumo: ReturnType<typeof resumir> }) {
  const ref = useRef<HTMLDivElement>(null)
  const ANTES = 10
  const DEPOIS = 24
  const LARG = 46
  const dias = Array.from({ length: ANTES + DEPOIS + 1 }, (_, i) => somarDias(hoje, i - ANTES))
  const fases = dias.map((d) => faseDaData(d, resumo))
  const W = dias.length * LARG
  const H = 110

  useEffect(() => {
    const el = ref.current
    if (el) el.scrollLeft = ANTES * LARG - el.clientWidth / 2 + LARG / 2
  }, [])

  // ondas: uma curva por fase, alta nos dias daquela fase e baixa nos outros (desenho suave)
  const onda = (fase: Fase, altura: number) => {
    const ys = fases.map((f) => (f === fase ? H - altura : H - 8))
    let d = `M 0 ${H} L 0 ${ys[0]}`
    ys.forEach((y, i) => {
      const x = i * LARG + LARG / 2
      const xPrev = (i - 1) * LARG + LARG / 2
      if (i === 0) d += ` L ${x} ${y}`
      else d += ` C ${xPrev + LARG / 2} ${ys[i - 1]}, ${x - LARG / 2} ${y}, ${x} ${y}`
    })
    d += ` L ${W} ${ys[ys.length - 1]} L ${W} ${H} Z`
    return d
  }

  // faixas com o nome das fases (dias seguidos da mesma fase viram uma pílula)
  const pilulas: { fase: Fase; de: number; ate: number }[] = []
  fases.forEach((f, i) => {
    if (!f) return
    const last = pilulas[pilulas.length - 1]
    if (last && last.fase === f && last.ate === i - 1) last.ate = i
    else pilulas.push({ fase: f, de: i, ate: i })
  })

  return (
    <div className="tab-faixa" ref={ref}>
      <div className="tab-faixa-trilho" style={{ width: W }}>
        <div className="tab-faixa-dias">
          {dias.map((d, i) => {
            const dt = isoParaData(d)
            const ehHoje = d === hoje
            const dia1 = dt.getUTCDate() === 1
            return (
              <div key={d} className={`tab-dia${ehHoje ? ' tab-dia--hoje' : ''}`} style={{ width: LARG }}>
                <span className="tab-dia-mes">{dia1 || i === 0 ? MESES_CURTOS[dt.getUTCMonth()] : ''}</span>
                <span className="tab-dia-sem">{SEMANA_CURTA[dt.getUTCDay()]}</span>
                <span className="tab-dia-num">{dt.getUTCDate()}</span>
              </div>
            )
          })}
        </div>
        <svg className="tab-ondas" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          {dias.map((d, i) => (
            <line key={d} x1={i * LARG + LARG / 2} x2={i * LARG + LARG / 2} y1="0" y2={H} stroke="#3d2c24" strokeOpacity={d === hoje ? 0.9 : 0.1} strokeWidth={d === hoje ? 2.5 : 1} />
          ))}
          {resumo.inicio && (
            <>
              <path d={onda('lutea', 70)} fill={COR.lutea} opacity="0.45" />
              <path d={onda('folicular', 55)} fill={COR.folicular} opacity="0.45" />
              <path d={onda('ovulacao', 88)} fill={COR.ovulacao} opacity="0.55" />
              <path d={onda('menstruacao', 80)} fill={COR.menstruacao} opacity="0.55" />
            </>
          )}
        </svg>
        <div className="tab-pilulas">
          {pilulas.map((p) => (
            <span
              key={`${p.fase}-${p.de}`}
              className="tab-pilula"
              style={{ left: p.de * LARG + 3, width: (p.ate - p.de + 1) * LARG - 6, background: COR[p.fase] }}
            >
              {p.ate - p.de >= 1 ? FASE_NOME[p.fase] : ''}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

export function TabelinhaPage() {
  const hoje = hojeIso()
  const [periodos, setPeriodos] = useState<Periodo[] | null>(null)
  const [logs, setLogs] = useState<LogDoDia[]>([])
  // o que está marcado na tela; só vai para o histórico ao tocar em "Salvar o meu dia"
  const [log, setLog] = useState<DiaLog>(LOG_VAZIO)
  const [salvoHoje, setSalvoHoje] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [folha, setFolha] = useState<null | 'inicio' | 'fim'>(null)
  const [dataFolha, setDataFolha] = useState(hoje)
  const [busy, setBusy] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [mensagem, setMensagem] = useState<MensagemCiclo | null>(null)
  const [abertoResumo, setAbertoResumo] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    const [p, l] = await Promise.all([
      supabase.from('menstrual_periods').select('id, start_on, end_on').order('start_on', { ascending: true }),
      supabase.from('menstrual_day_logs').select('day, flow, symptoms, mood').order('day', { ascending: false }).limit(400),
    ])
    if (p.error) {
      setErro('Não foi possível abrir a sua tabelinha agora. Tente de novo.')
      setPeriodos([])
      return
    }
    setPeriodos((p.data ?? []) as Periodo[])
    const todos = ((l.data ?? []) as LogDoDia[]).map((x) => ({ ...x, symptoms: x.symptoms ?? [] }))
    setLogs(todos)
    const d = todos.find((x) => x.day === hoje)
    if (d) {
      setLog({ flow: d.flow ?? null, symptoms: d.symptoms, mood: d.mood ?? null })
      setSalvoHoje(true)
    }
  }, [hoje])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const resumo = useMemo(() => resumir(periodos ?? [], hoje), [periodos, hoje])
  const frase = fraseCentral(resumo)
  const ultimo = periodos && periodos.length > 0 ? ordenar(periodos)[periodos.length - 1] : null
  const emAndamento = !!ultimo && !ultimo.end_on && resumo.menstruadaAgora

  function avisar(t: string) {
    setAviso(t)
    window.setTimeout(() => setAviso(null), 3500)
  }

  /** Resumo de um ciclo que já fechou (de um início até o dia antes do próximo). */
  function resumoDoCiclo(inicio: string, proximoInicio: string): MensagemCiclo {
    const dosDias = logs.filter((l) => l.day >= inicio && l.day < proximoInicio)
    return mensagemDoCiclo(dosDias, diasEntre(inicio, proximoInicio), resumo.ciclo)
  }

  async function salvarFolha() {
    if (!folha || busy) return
    setBusy(true)
    setErro(null)
    if (folha === 'inicio') {
      const anteriores = ordenar(periodos ?? []).filter((p) => p.start_on < dataFolha)
      const anterior = anteriores[anteriores.length - 1]
      const { error } = await supabase.from('menstrual_periods').insert({ start_on: dataFolha })
      if (error) setErro(error.code === '23505' ? 'Essa data já está anotada.' : 'Não foi possível anotar. Tente de novo.')
      else if (anterior && diasEntre(anterior.start_on, dataFolha) >= 15) setMensagem(resumoDoCiclo(anterior.start_on, dataFolha))
      else avisar('Anotado! Cuide-se com carinho hoje. 🌸')
    } else if (ultimo) {
      const { error } = await supabase.from('menstrual_periods').update({ end_on: dataFolha }).eq('id', ultimo.id)
      if (error) setErro('A data do fim precisa ser depois do início (até 20 dias).')
      else avisar('Pronto, anotado o fim da menstruação. 🌷')
    }
    setBusy(false)
    setFolha(null)
    await carregar()
  }

  async function apagar(p: Periodo) {
    if (!window.confirm(`Apagar a menstruação que começou em ${dataCurta(p.start_on)}? Não dá para desfazer.`)) return
    const { error } = await supabase.from('menstrual_periods').delete().eq('id', p.id)
    if (error) setErro('Não foi possível apagar. Tente de novo.')
    await carregar()
  }

  function marcar(novo: DiaLog) {
    setLog(novo)
    setSalvoHoje(false)
  }

  async function salvarDia() {
    setBusy(true)
    const { error } = await supabase
      .from('menstrual_day_logs')
      .upsert({ day: hoje, flow: log.flow, symptoms: log.symptoms, mood: log.mood, updated_at: new Date().toISOString() }, { onConflict: 'profile_id,day' })
    setBusy(false)
    if (error) {
      setErro('Não foi possível salvar o seu dia. Tente de novo.')
      return
    }
    setSalvoHoje(true)
    avisar('Seu dia foi salvo no histórico. 💛')
    await carregar()
  }

  if (periodos === null) return <p className="home-muted">Carregando…</p>

  const historico = ordenar(periodos).reverse()
  const diasAnotados = logs.slice(0, 14)

  return (
    <section className="tab-page">
      <h2 className="tab-titulo">Tabelinha de Menstruação</h2>

      <div className="tab-painel">
        <Anel ciclo={resumo.ciclo} duracao={resumo.duracao} diaHoje={resumo.diaDoCiclo}>
          <span className="tab-centro-1">{frase.linha1}</span>
          <strong className="tab-centro-2">{frase.linha2}</strong>
          <button
            type="button"
            className="tab-btn-principal"
            onClick={() => {
              setDataFolha(hoje)
              setFolha(emAndamento ? 'fim' : 'inicio')
            }}
          >
            {emAndamento ? 'Avisar que terminou' : 'Registrar menstruação'}
          </button>
          {emAndamento && <span className="tab-centro-dica">Toque quando a menstruação acabar</span>}
        </Anel>

        <Faixa hoje={hoje} resumo={resumo} />

        {resumo.diaDoCiclo !== null && (
          <p className="tab-dia-ciclo">
            Dia {resumo.diaDoCiclo} de {resumo.ciclo} do ciclo
          </p>
        )}
        <p className="tab-hoje">Hoje</p>
      </div>

      {aviso && (
        <p className="tab-aviso-ok" role="status">
          {aviso}
        </p>
      )}
      {erro && (
        <p className="auth-error" role="alert">
          {erro}
        </p>
      )}

      {resumo.inicio && (
        <div className="tab-cards">
          <div className="tab-card">
            <span>Próxima menstruação</span>
            <strong>{resumo.proxima ? dataCurta(resumo.proxima) : '–'}</strong>
          </div>
          <div className="tab-card">
            <span>Dias férteis</span>
            <strong>
              {resumo.ferteisDe && resumo.ferteisAte ? `${dataCurta(resumo.ferteisDe)} a ${dataCurta(resumo.ferteisAte)}` : '–'}
            </strong>
          </div>
          <div className="tab-card">
            <span>Ciclo médio</span>
            <strong>{resumo.ciclo} dias</strong>
          </div>
          <div className="tab-card">
            <span>Fase agora</span>
            <strong>{resumo.fase ? FASE_NOME[resumo.fase] : '–'}</strong>
          </div>
        </div>
      )}

      <div className="tab-bloco">
        <h3>O que é cada fase</h3>
        <ul className="tab-legenda">
          {(['menstruacao', 'folicular', 'ovulacao', 'lutea'] as const).map((f) => (
            <li key={f} className={resumo.fase === f ? 'tab-legenda--agora' : undefined}>
              <span className="tab-legenda-cor" style={{ background: COR[f] }} aria-hidden="true" />
              <span>
                <strong>
                  {FASE_NOME[f]}
                  {resumo.fase === f ? ' · você está aqui' : ''}
                </strong>
                <small>{FASE_EXPLICA[f]}</small>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="tab-bloco">
        <h3>Como você está hoje?</h3>
        <p className="tab-rotulo">Fluxo</p>
        <div className="tab-chips">
          {(['leve', 'medio', 'intenso'] as const).map((f) => (
            <button
              key={f}
              type="button"
              className={`tab-chip${log.flow === f ? ' tab-chip--on' : ''}`}
              aria-pressed={log.flow === f}
              onClick={() => marcar({ ...log, flow: log.flow === f ? null : f })}
            >
              {f === 'leve' ? 'Leve' : f === 'medio' ? 'Médio' : 'Intenso'}
            </button>
          ))}
        </div>
        <p className="tab-rotulo">Sintomas</p>
        <div className="tab-chips">
          {SINTOMAS.map((s) => {
            const on = log.symptoms.includes(s)
            return (
              <button
                key={s}
                type="button"
                className={`tab-chip${on ? ' tab-chip--on' : ''}`}
                aria-pressed={on}
                onClick={() => marcar({ ...log, symptoms: on ? log.symptoms.filter((x) => x !== s) : [...log.symptoms, s] })}
              >
                {s}
              </button>
            )
          })}
        </div>
        <p className="tab-rotulo">Humor</p>
        <div className="tab-chips">
          {HUMORES.map((h) => (
            <button
              key={h}
              type="button"
              className={`tab-chip${log.mood === h ? ' tab-chip--on' : ''}`}
              aria-pressed={log.mood === h}
              onClick={() => marcar({ ...log, mood: log.mood === h ? null : h })}
            >
              {h}
            </button>
          ))}
        </div>
        <button type="button" className="tab-btn-principal tab-salvar" onClick={() => void salvarDia()} disabled={busy}>
          {salvoHoje ? 'Salvo ✓ (toque para salvar de novo)' : 'Salvar o meu dia'}
        </button>
      </div>

      <div className="tab-bloco">
        <h3>Histórico</h3>
        {historico.length === 0 ? (
          <p className="home-muted">Quando a menstruação vier, toque em Registrar menstruação. Com duas anotadas, a tabelinha aprende o seu ciclo.</p>
        ) : (
          <ul className="tab-historico">
            {historico.map((p, i) => {
              const anterior = historico[i + 1]
              const ciclo = anterior ? diasEntre(anterior.start_on, p.start_on) : null
              const dur = p.end_on ? diasEntre(p.start_on, p.end_on) + 1 : null
              const proximo = historico[i - 1]
              const fechado = !!proximo && diasEntre(p.start_on, proximo.start_on) >= 15
              const msg = fechado ? resumoDoCiclo(p.start_on, proximo.start_on) : null
              return (
                <li key={p.id} className="tab-historico-item">
                  <div className="tab-historico-linha">
                    <span>
                      <strong>Começou {dataCurta(p.start_on)}</strong>
                      <small>
                        {dur ? `durou ${dur} ${dur === 1 ? 'dia' : 'dias'}` : 'sem data de fim'}
                        {ciclo ? ` · ciclo de ${ciclo} dias` : ''}
                      </small>
                    </span>
                    <span className="tab-historico-acoes">
                      {msg && (
                        <button type="button" className="tab-link" onClick={() => setAbertoResumo(abertoResumo === p.id ? null : p.id)}>
                          {abertoResumo === p.id ? 'Fechar' : 'Ver resumo'}
                        </button>
                      )}
                      <button type="button" className="tab-apagar" onClick={() => void apagar(p)} aria-label={`Apagar a de ${dataCurta(p.start_on)}`}>
                        Apagar
                      </button>
                    </span>
                  </div>
                  {msg && abertoResumo === p.id && (
                    <div className="tab-resumo">
                      {msg.linhas.map((l) => (
                        <p key={l}>{l}</p>
                      ))}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        {diasAnotados.length > 0 && (
          <>
            <p className="tab-rotulo">Seus dias anotados</p>
            <ul className="tab-dias-anotados">
              {diasAnotados.map((d) => (
                <li key={d.day}>
                  <strong>{dataCurta(d.day)}</strong>
                  <span>
                    {[
                      d.flow ? `fluxo ${d.flow === 'medio' ? 'médio' : d.flow}` : null,
                      d.symptoms.length > 0 ? d.symptoms.join(', ').toLowerCase() : null,
                      d.mood ? `humor: ${d.mood.toLowerCase()}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'sem marcações'}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <p className="tab-nota">
        As datas são uma estimativa pela média dos seus ciclos e não servem como método para evitar gravidez. Ciclo muito
        irregular, dor forte ou atraso que preocupa? Converse com a sua ginecologista. Só você vê a sua tabelinha.
      </p>

      {folha && (
        <div className="tab-folha-fundo" onClick={() => setFolha(null)}>
          <div className="tab-folha" role="dialog" aria-modal="true" aria-label={folha === 'inicio' ? 'Registrar menstruação' : 'Fim da menstruação'} onClick={(e) => e.stopPropagation()}>
            <h3>{folha === 'inicio' ? 'Quando a menstruação começou?' : 'Em que dia a menstruação terminou?'}</h3>
            <input
              type="date"
              value={dataFolha}
              max={hoje}
              min={folha === 'fim' && ultimo ? ultimo.start_on : dataParaIso(new Date(Date.now() - 400 * 86400000))}
              onChange={(e) => setDataFolha(e.target.value || hoje)}
            />
            <div className="tab-folha-acoes">
              <button type="button" className="tab-chip" onClick={() => setFolha(null)}>
                Cancelar
              </button>
              <button type="button" className="tab-btn-principal" onClick={() => void salvarFolha()} disabled={busy}>
                {busy ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {mensagem && (
        <div className="tab-folha-fundo tab-folha-fundo--meio" onClick={() => setMensagem(null)}>
          <div className="tab-mensagem" role="dialog" aria-modal="true" aria-label={mensagem.titulo} onClick={(e) => e.stopPropagation()}>
            <span className="tab-mensagem-flor" aria-hidden="true">
              🌸
            </span>
            <h3>{mensagem.titulo}</h3>
            {mensagem.linhas.map((l) => (
              <p key={l}>{l}</p>
            ))}
            <p className="tab-mensagem-fim">Um novo ciclo começa agora. Cuide-se com carinho. 💛</p>
            <button type="button" className="tab-btn-principal" onClick={() => setMensagem(null)}>
              Obrigada!
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
