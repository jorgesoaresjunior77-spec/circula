import { useState } from 'react'
import { BR_STATES } from '../lib/travel'

// Créditos das fotos dos estados (Wikimedia Commons, licenças livres que pedem o nome de quem fotografou).
interface Credito {
  lugar: string
  autor: string
  licenca: string
  fonte: string
}

export function TravelPhotoCredits() {
  const [lista, setLista] = useState<Record<string, Credito> | null>(null)
  const [aberto, setAberto] = useState(false)

  async function abrir() {
    setAberto((v) => !v)
    if (lista) return
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}estados/creditos.json`)
      setLista((await r.json()) as Record<string, Credito>)
    } catch {
      setLista({})
    }
  }

  return (
    <div className="tv-credits">
      <button type="button" className="water-link" onClick={() => void abrir()} aria-expanded={aberto}>
        {aberto ? 'Fechar créditos das fotos' : 'Créditos das fotos dos estados'}
      </button>
      {aberto && lista && (
        <ul>
          {BR_STATES.filter((s) => lista[s.uf]).map((s) => {
            const c = lista[s.uf]
            return (
              <li key={s.uf}>
                <strong>{s.name}</strong>: {c.lugar}. Foto de {c.autor}, {c.licenca},{' '}
                <a href={c.fonte} target="_blank" rel="noopener noreferrer">
                  Wikimedia Commons
                </a>
                .
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
