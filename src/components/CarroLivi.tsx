import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { AVISO_PROFISSIONAL, CARRO_BASE, SERVICOS_AUTOMOTIVOS, TEMAS, buscarNaBase } from '../lib/carroConhecimento'
import type { CarroTopico } from '../lib/carroConhecimento'
import { RoboGuia } from './RoboGuia'

// "Pergunte à Livi": respostas já prontas da base de orientação (nada é inventado na hora).
// Sempre diz quando é preciso um profissional e leva aos serviços reais cadastrados em "Na minha cidade".

type CidadeCat = { id: string; nome: string }

function useCategoriasDaCidade() {
  const [cats, setCats] = useState<CidadeCat[]>([])
  useEffect(() => {
    let cancelled = false
    void supabase
      .from('city_categories')
      .select('id, nome')
      .in('nome', [...SERVICOS_AUTOMOTIVOS])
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

function Topico({ t, cats, onGoCity, semTitulo = false }: { t: CarroTopico; cats: CidadeCat[]; onGoCity: (ids: string[]) => void; semTitulo?: boolean }) {
  const ids = (t.servicos ?? []).map((n) => cats.find((c) => c.nome === n)).filter((c): c is CidadeCat => !!c)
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
      <strong>Próximos passos</strong>
      <ol>
        {t.passos.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ol>
      <p className={`car-livi-aviso car-livi-aviso--${t.profissional}`}>{AVISO_PROFISSIONAL[t.profissional]}</p>
      {ids.length > 0 && (
        <div className="car-livi-servicos">
          <span>Encontrar na minha cidade:</span>
          {ids.map((c) => (
            <button key={c.id} type="button" className="livi-chip" onClick={() => onGoCity([c.id])}>
              {c.nome}
            </button>
          ))}
        </div>
      )}
    </article>
  )
}

export function CarroLivi({ onGoCity }: { onGoCity: (ids: string[]) => void }) {
  const cats = useCategoriasDaCidade()
  const [texto, setTexto] = useState('')
  const [achados, setAchados] = useState<CarroTopico[] | null>(null)
  const [tema, setTema] = useState<string | null>(null)

  function perguntar(ev: FormEvent) {
    ev.preventDefault()
    setTema(null)
    setAchados(buscarNaBase(texto))
  }

  const doTema = tema ? CARRO_BASE.filter((t) => t.tema === tema) : []

  return (
    <div className="car-livi">
      <div className="livi-cadastro-topo">
        <RoboGuia cena="neutro" tamanho={56} mudo />
        <p className="livi-cadastro-fala">
          <strong>Oi, eu sou a Livi!</strong> Conte o que está acontecendo com o seu carro e eu te ajudo a entender o que pode ser e o que fazer.
        </p>
      </div>
      <form className="fin-campo" onSubmit={perguntar}>
        <span>Sua dúvida</span>
        <input type="text" maxLength={200} value={texto} onChange={(x) => setTexto(x.target.value)} placeholder="Ex.: o carro não liga e faz tec tec" />
        <button type="submit" className="water-primary">
          Perguntar à Livi
        </button>
      </form>

      {achados && achados.length === 0 && (
        <p className="home-muted" role="status">
          Não encontrei isso na minha base. Tente com outras palavras, escolha um assunto abaixo ou veja a lista completa em "Dúvidas e respostas".
        </p>
      )}
      {achados && achados.map((t) => <Topico key={t.id} t={t} cats={cats} onGoCity={onGoCity} />)}

      <h3 className="fin-subtitulo">Assuntos</h3>
      <div className="livi-cadastro-chips" role="group" aria-label="Assuntos do Carro em Dia">
        {TEMAS.map((t) => (
          <button
            key={t}
            type="button"
            className={`livi-chip${tema === t ? ' livi-chip--on' : ''}`}
            aria-pressed={tema === t}
            onClick={() => {
              setAchados(null)
              setTema(tema === t ? null : t)
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {doTema.map((t) => (
        <Topico key={t.id} t={t} cats={cats} onGoCity={onGoCity} />
      ))}

      <h3 className="fin-subtitulo">Encontre ajuda perto de você</h3>
      <p className="home-muted">Profissionais e lugares cadastrados no Círcula, por categoria. Mostramos só quem está realmente cadastrado.</p>
      <div className="livi-cadastro-chips">
        {SERVICOS_AUTOMOTIVOS.map((nome) => {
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


/** Todas as dúvidas, por assunto: toque na pergunta para ver a resposta, os próximos passos e quando chamar um profissional. */
function LupaIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  )
}

/** Dúvidas e respostas no mesmo formato da Central de Ajuda do Círcula: busca, assuntos com contador e respostas que abrem. */
export function CarroDuvidas({ onGoCity }: { onGoCity: (ids: string[]) => void }) {
  const cats = useCategoriasDaCidade()
  const [busca, setBusca] = useState('')
  const [tema, setTema] = useState<string | null>(null)
  const termo = busca.trim()
  const achados = termo.length >= 3 ? buscarNaBase(termo, 20) : null
  const temas = TEMAS.map((t) => ({ tema: t, itens: CARRO_BASE.filter((x) => x.tema === t) })).filter((t) => t.itens.length > 0)
  const aberto = tema ? temas.find((t) => t.tema === tema) ?? null : null
  return (
    <div className="help-page car-help">
      <p className="home-muted">
        {CARRO_BASE.length} dúvidas comuns de quem dirige, com resposta simples, o que fazer e quando procurar um profissional.
      </p>
      <label className="help-search">
        <span className="help-search-icon">
          <LupaIcon />
        </span>
        <input
          type="text"
          inputMode="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Pesquise sua dúvida: pneu, bateria, IPVA…"
          aria-label="Pesquisar nas dúvidas do Carro em Dia"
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
