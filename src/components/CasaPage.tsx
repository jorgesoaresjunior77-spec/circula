import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { sendToCity } from '../lib/carro'
import { AVISO_PROFISSIONAL_CASA, CASA_BASE, SERVICOS_CASA, TEMAS_CASA, buscarNaCasa } from '../lib/casaConhecimento'
import type { CasaTopico } from '../lib/casaConhecimento'
import { RoboGuia } from './RoboGuia'
import { CasaIcon } from './CasaIcon'

// Minha Casa (02/12/2026): dúvidas sobre a casa, do conserto à reforma, no mesmo formato do Carro em Dia. Respostas
// fixas (lib/casaConhecimento*), sempre dizendo quando chamar um profissional e levando a "Na minha cidade".
// Avulso de R$ 4,50, também no Premium; o bloqueio de quem não liberou fica no Dashboard (TOOL_BY_NAV).

type CidadeCat = { id: string; nome: string }

/** Todas as categorias citadas na base (mais as da lista "Encontre ajuda"), só as que existem e estão ativas. */
const NOMES_CATEGORIAS = [...new Set([...SERVICOS_CASA, ...CASA_BASE.flatMap((t) => t.servicos ?? [])])]

function useCategoriasDaCasa() {
  const [cats, setCats] = useState<CidadeCat[]>([])
  useEffect(() => {
    let cancelled = false
    void supabase
      .from('city_categories')
      .select('id, nome')
      .in('nome', NOMES_CATEGORIAS)
      .eq('status', 'ativa')
      .then(({ data }) => {
        if (!cancelled) setCats((data ?? []) as CidadeCat[])
      })
    return () => {
      cancelled = true
    }
  }, [])
  return cats
}

function Aviso() {
  return (
    <p className="car-aviso" role="note">
      Orientações gerais, que não substituem a avaliação de um profissional. Em gás, fiação e rachaduras que crescem, não faça sozinha. Em emergência, ligue 193 (bombeiros), 192 (SAMU) ou 199 (Defesa Civil).
    </p>
  )
}

function Topico({ t, cats, onGoCity, semTitulo = false }: { t: CasaTopico; cats: CidadeCat[]; onGoCity: (ids: string[]) => void; semTitulo?: boolean }) {
  const achadas = (t.servicos ?? []).map((n) => cats.find((c) => c.nome === n)).filter((c): c is CidadeCat => !!c)
  return (
    <article className="car-livi-card">
      {!semTitulo && <h4>{t.pergunta}</h4>}
      <p>{t.resposta}</p>
      {t.causas && (
        <>
          <strong>Possíveis causas</strong>
          <ul>
            {t.causas.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </>
      )}
      <strong>O que fazer</strong>
      <ol>
        {t.passos.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ol>
      <p className={`car-livi-aviso car-livi-aviso--${t.profissional}`}>{AVISO_PROFISSIONAL_CASA[t.profissional]}</p>
      {achadas.length > 0 && (
        <div className="car-livi-servicos">
          <span>Encontrar na minha cidade:</span>
          {achadas.map((c) => (
            <button key={c.id} type="button" className="livi-chip" onClick={() => onGoCity([c.id])}>
              {c.nome}
            </button>
          ))}
        </div>
      )}
    </article>
  )
}

function LupaIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  )
}

/** Dúvidas e respostas no formato da Central de Ajuda: busca, assuntos com contador e respostas que abrem. */
function CasaDuvidas({ cats, onGoCity }: { cats: CidadeCat[]; onGoCity: (ids: string[]) => void }) {
  const [busca, setBusca] = useState('')
  const [tema, setTema] = useState<string | null>(null)
  const termo = busca.trim()
  const achados = termo.length >= 3 ? buscarNaCasa(termo, 20) : null
  const temas = TEMAS_CASA.map((t) => ({ tema: t, itens: CASA_BASE.filter((x) => x.tema === t) })).filter((t) => t.itens.length > 0)
  const aberto = tema ? temas.find((t) => t.tema === tema) ?? null : null
  return (
    <div className="help-page car-help">
      <p className="home-muted">{CASA_BASE.length} dúvidas comuns sobre a casa, com resposta simples, o que fazer e quando chamar um profissional.</p>
      <label className="help-search">
        <span className="help-search-icon">
          <LupaIcon />
        </span>
        <input
          type="text"
          inputMode="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Pesquise: vazamento, disjuntor, mofo…"
          aria-label="Pesquisar nas dúvidas da Minha Casa"
          autoComplete="off"
          enterKeyHint="search"
        />
      </label>
      {achados ? (
        <div className="help-results" aria-live="polite">
          <p className="help-count">
            {achados.length === 0 ? 'Nenhuma resposta encontrada.' : achados.length === 1 ? '1 resposta encontrada' : `${achados.length} respostas encontradas`}
          </p>
          {achados.length === 0 ? (
            <p className="home-muted">Tente outras palavras ou veja os assuntos.</p>
          ) : (
            achados.map((t) => (
              <details key={t.id} className="car-duvida help-item">
                <summary>{t.pergunta}</summary>
                <Topico t={t} cats={cats} onGoCity={onGoCity} semTitulo />
              </details>
            ))
          )}
        </div>
      ) : aberto ? (
        <div className="help-category-view">
          <button type="button" className="help-back" onClick={() => setTema(null)}>
            ‹ Todos os assuntos
          </button>
          <h3>{aberto.tema}</h3>
          {aberto.itens.map((t) => (
            <details key={t.id} className="car-duvida help-item">
              <summary>{t.pergunta}</summary>
              <Topico t={t} cats={cats} onGoCity={onGoCity} semTitulo />
            </details>
          ))}
        </div>
      ) : (
        <ul className="help-categories">
          {temas.map((t) => (
            <li key={t.tema}>
              <button type="button" className="help-category" onClick={() => setTema(t.tema)}>
                <span className="help-category-text">
                  <strong>{t.tema}</strong>
                  <span>{t.itens.slice(0, 2).map((x) => x.pergunta).join(' · ')}</span>
                </span>
                <span className="help-category-count">{t.itens.length}</span>
                <span aria-hidden="true">›</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** "Pergunte à Livi": acha as respostas prontas que combinam com o que ela escreveu (nada é inventado na hora). */
function CasaLivi({ cats, onGoCity }: { cats: CidadeCat[]; onGoCity: (ids: string[]) => void }) {
  const [texto, setTexto] = useState('')
  const [achados, setAchados] = useState<CasaTopico[] | null>(null)

  function perguntar(ev: FormEvent) {
    ev.preventDefault()
    setAchados(buscarNaCasa(texto))
  }

  return (
    <div className="car-livi">
      <div className="livi-cadastro-topo">
        <RoboGuia cena="neutro" tamanho={56} mudo />
        <p className="livi-cadastro-fala">
          <strong>Oi, eu sou a Livi!</strong> Conte o que está acontecendo na sua casa e eu te ajudo a entender o que pode ser e o que fazer.
        </p>
      </div>
      <form className="fin-campo" onSubmit={perguntar}>
        <span>Sua dúvida</span>
        <input type="text" maxLength={200} value={texto} onChange={(x) => setTexto(x.target.value)} placeholder="Ex.: o disjuntor cai quando ligo o chuveiro" />
        <button type="submit" className="water-primary">
          Perguntar à Livi
        </button>
      </form>
      {achados && achados.length === 0 && (
        <p className="home-muted" role="status">
          Não encontrei isso na minha base. Tente com outras palavras ou veja a lista completa em "Dúvidas e respostas".
        </p>
      )}
      {achados && achados.map((t) => <Topico key={t.id} t={t} cats={cats} onGoCity={onGoCity} />)}

      <h3 className="fin-subtitulo">Encontre ajuda perto de você</h3>
      <p className="home-muted">Profissionais e lojas cadastrados no Círcula, por categoria. Mostramos só quem está realmente cadastrado.</p>
      <div className="livi-cadastro-chips">
        {SERVICOS_CASA.map((nome) => {
          const c = cats.find((x) => x.nome === nome)
          if (!c) return null
          return (
            <button key={nome} type="button" className="livi-chip" onClick={() => onGoCity([c.id])}>
              {nome}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function CasaPage({ onOpenCity }: { onOpenCity: () => void }) {
  const cats = useCategoriasDaCasa()
  const [tab, setTab] = useState<'duvidas' | 'livi'>('duvidas')
  const irParaCidade = (ids: string[]) => {
    sendToCity(ids)
    onOpenCity()
  }
  return (
    <section className="car-page casa-page">
      <header className="car-head">
        <h2>
          <CasaIcon size={30} /> Minha Casa
        </h2>
        <p className="home-muted">Do cano que pinga à reforma: o que pode ser, o que fazer e quando chamar alguém.</p>
      </header>
      <div className="cty-tabs" role="tablist" aria-label="Minha Casa">
        {(
          [
            ['duvidas', 'Dúvidas e respostas'],
            ['livi', 'Pergunte à Livi'],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={`cty-tab${tab === k ? ' cty-tab--on' : ''}`} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'duvidas' ? <CasaDuvidas cats={cats} onGoCity={irParaCidade} /> : <CasaLivi cats={cats} onGoCity={irParaCidade} />}
      <Aviso />
    </section>
  )
}
