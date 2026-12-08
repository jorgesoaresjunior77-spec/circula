import { useState } from 'react'
import { useRecipePages } from '../hooks/useRecipePages'
import type { MagazineIssue } from '../types/magazine'
import { MagazineReader } from './HomeMagazineStrip'

// Botão "Ler em formato revista" da receita. Reaproveita o leitor da
// revista (virada de página, zoom, download). Sem páginas cadastradas, não
// aparece.

interface Props {
  recipeId: string
  communityId: string
  title: string
  coverPath: string | null
}

export function RecipeMagazineView({ recipeId, communityId, title }: Props) {
  const { pages } = useRecipePages(recipeId, communityId)
  const [open, setOpen] = useState(false)

  if (pages.length === 0) return null

  const issue: MagazineIssue = {
    id: recipeId,
    community_id: communityId,
    title,
    // A foto do card (recortada em 3:4 no envio) não entra no leitor: ele abre direto
    // na primeira página da receita, inteira.
    cover_path: pages[0].image_path,
    release_date: '',
    pages: pages.slice(1).map((p) => ({
      id: p.id,
      issue_id: recipeId,
      position: p.position,
      image_path: p.image_path,
    })),
  }

  return (
    <>
      <button type="button" className="rec-cta" onClick={() => setOpen(true)}>
        Ler em formato revista
      </button>
      {open && <MagazineReader issue={issue} onClose={() => setOpen(false)} />}
    </>
  )
}
