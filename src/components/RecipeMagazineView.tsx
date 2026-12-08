import { useState } from 'react'
import { useRecipePages } from '../hooks/useRecipePages'
import type { MagazineIssue } from '../types/magazine'
import { MagazineReader, useCoverRatio } from './HomeMagazineStrip'

// Botão "Ler em formato revista" da receita. Reaproveita o leitor da
// revista (virada de página, zoom, download). Sem páginas cadastradas, não
// aparece.

interface Props {
  recipeId: string
  communityId: string
  title: string
  coverPath: string | null
}

export function RecipeMagazineView({ recipeId, communityId, title, coverPath }: Props) {
  const { pages } = useRecipePages(recipeId, communityId)
  const [open, setOpen] = useState(false)
  const coverRatio = useCoverRatio(coverPath)
  const pageRatio = useCoverRatio(pages[0]?.image_path)

  if (pages.length === 0) return null

  // Como na receita de salmão, o leitor abre pela capa inteira. Se a capa tem outro
  // formato das páginas (foi recortada ao enviar), ela não entra: abre na primeira página.
  const coverFits = !!coverPath && !!coverRatio && !!pageRatio && Math.abs(coverRatio - pageRatio) / pageRatio < 0.04
  const slides = coverFits ? pages : pages.slice(1)
  const first = coverFits ? coverPath : pages[0].image_path

  const issue: MagazineIssue = {
    id: recipeId,
    community_id: communityId,
    title,
    cover_path: first,
    release_date: '',
    pages: slides.map((p) => ({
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
