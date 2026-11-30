import { useEffect, useMemo, useState } from 'react'

// Tabela FIPE simples, só de carros: marca → modelo → ano → valor atual.
// Os dados vêm da consulta pública da Tabela FIPE (parallelum.com.br/fipe), direto do aparelho:
// nada é guardado no Círcula.

const API = 'https://parallelum.com.br/fipe/api/v1/carros'

interface Opcao {
  codigo: string
  nome: string
}

interface Valor {
  Valor: string
  Marca: string
  Modelo: string
  AnoModelo: number
  Combustivel: string
  MesReferencia: string
  CodigoFipe: string
}

async function pegar<T>(url: string): Promise<T> {
  const r = await fetch(url)
  if (!r.ok) throw new Error(String(r.status))
  return (await r.json()) as T
}

const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function CarroFipe() {
  const [marcas, setMarcas] = useState<Opcao[]>([])
  const [modelos, setModelos] = useState<Opcao[]>([])
  const [anos, setAnos] = useState<Opcao[]>([])
  const [marca, setMarca] = useState('')
  const [modelo, setModelo] = useState('')
  const [ano, setAno] = useState('')
  const [filtro, setFiltro] = useState('')
  const [buscaMarca, setBuscaMarca] = useState('')
  const [valor, setValor] = useState<Valor | null>(null)
  const [carregando, setCarregando] = useState<string | null>('marcas')
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    let cancel = false
    pegar<Opcao[]>(`${API}/marcas`)
      .then((d) => {
        if (!cancel) setMarcas(d.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')))
      })
      .catch(() => {
        if (!cancel) setErro('Não foi possível abrir a Tabela FIPE agora. Confira a internet e tente de novo.')
      })
      .finally(() => {
        if (!cancel) setCarregando(null)
      })
    return () => {
      cancel = true
    }
  }, [])

  function escolherMarca(codigo: string) {
    setMarca(codigo)
    setModelo('')
    setAno('')
    setFiltro('')
    setModelos([])
    setAnos([])
    setValor(null)
    setErro(null)
    if (!codigo) return
    setCarregando('modelos')
    pegar<{ modelos: { codigo: number; nome: string }[] }>(`${API}/marcas/${codigo}/modelos`)
      .then((d) => setModelos(d.modelos.map((m) => ({ codigo: String(m.codigo), nome: m.nome }))))
      .catch(() => setErro('Não foi possível carregar os modelos. Tente de novo.'))
      .finally(() => setCarregando(null))
  }

  function escolherModelo(codigo: string) {
    setModelo(codigo)
    setAno('')
    setAnos([])
    setValor(null)
    setErro(null)
    if (!codigo) return
    setCarregando('anos')
    pegar<Opcao[]>(`${API}/marcas/${marca}/modelos/${codigo}/anos`)
      .then((d) => setAnos(d))
      .catch(() => setErro('Não foi possível carregar os anos. Tente de novo.'))
      .finally(() => setCarregando(null))
  }

  function escolherAno(codigo: string) {
    setAno(codigo)
    setValor(null)
    setErro(null)
    if (!codigo) return
    setCarregando('valor')
    pegar<Valor>(`${API}/marcas/${marca}/modelos/${modelo}/anos/${codigo}`)
      .then((d) => setValor(d))
      .catch(() => setErro('Não foi possível consultar o valor. Tente de novo.'))
      .finally(() => setCarregando(null))
  }

  const marcasVisiveis = useMemo(() => {
    const f = norm(buscaMarca.trim())
    const lista = f ? marcas.filter((m) => norm(m.nome).includes(f)) : marcas
    // a marca já escolhida continua na lista, mesmo fora do filtro
    return marca && !lista.some((m) => m.codigo === marca) ? [...marcas.filter((m) => m.codigo === marca), ...lista] : lista
  }, [marcas, buscaMarca, marca])

  const modelosVisiveis = useMemo(() => {
    const f = norm(filtro.trim())
    return f ? modelos.filter((m) => norm(m.nome).includes(f)) : modelos
  }, [modelos, filtro])

  return (
    <div className="fipe">
      <p className="home-muted">Consulte o valor de mercado de um carro pela Tabela FIPE: escolha a marca, o modelo e o ano.</p>

      <label className="fin-campo">
        <span>Escreva a marca</span>
        <input
          value={buscaMarca}
          onChange={(e) => {
            const v = e.target.value
            setBuscaMarca(v)
            // escreveu o nome inteiro de uma marca: já escolhe
            const exata = marcas.find((m) => norm(m.nome) === norm(v.trim()))
            if (exata && exata.codigo !== marca) escolherMarca(exata.codigo)
          }}
          placeholder="Ex.: Volkswagen, Fiat, Chevrolet"
          autoComplete="off"
        />
      </label>
      <label className="fin-campo">
        <span>Marca</span>
        <select value={marca} onChange={(e) => escolherMarca(e.target.value)} disabled={marcas.length === 0}>
          <option value="">{carregando === 'marcas' ? 'Carregando…' : `Escolha a marca (${marcasVisiveis.length})`}</option>
          {marcasVisiveis.map((m) => (
            <option key={m.codigo} value={m.codigo}>
              {m.nome}
            </option>
          ))}
        </select>
      </label>

      {marca && (
        <>
          {modelos.length > 12 && (
            <label className="fin-campo">
              <span>Procurar o modelo</span>
              <input value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Ex.: Gol, Onix, HB20" />
            </label>
          )}
          <label className="fin-campo">
            <span>Modelo</span>
            <select value={modelo} onChange={(e) => escolherModelo(e.target.value)} disabled={modelos.length === 0}>
              <option value="">{carregando === 'modelos' ? 'Carregando…' : `Escolha o modelo (${modelosVisiveis.length})`}</option>
              {modelosVisiveis.map((m) => (
                <option key={m.codigo} value={m.codigo}>
                  {m.nome}
                </option>
              ))}
            </select>
          </label>
        </>
      )}

      {modelo && (
        <label className="fin-campo">
          <span>Ano</span>
          <select value={ano} onChange={(e) => escolherAno(e.target.value)} disabled={anos.length === 0}>
            <option value="">{carregando === 'anos' ? 'Carregando…' : 'Escolha o ano'}</option>
            {anos.map((a) => (
              <option key={a.codigo} value={a.codigo}>
                {a.nome.replace(/^32000/, 'Zero km')}
              </option>
            ))}
          </select>
        </label>
      )}

      {carregando === 'valor' && <p className="home-muted">Consultando o valor…</p>}
      {erro && (
        <p className="auth-error" role="alert">
          {erro}
        </p>
      )}

      {valor && (
        <article className="fipe-result" aria-live="polite">
          <p className="fipe-result-label">Valor atual na Tabela FIPE</p>
          <p className="fipe-result-valor">{valor.Valor}</p>
          <p className="fipe-result-carro">
            {valor.Marca} · {valor.Modelo}
          </p>
          <p className="fipe-result-meta">
            {valor.AnoModelo === 32000 ? 'Zero km' : valor.AnoModelo} · {valor.Combustivel} · referência de {valor.MesReferencia.trim()}
          </p>
        </article>
      )}
    </div>
  )
}
