import { useState } from 'react'
import { useRecipePages } from '../hooks/useRecipePages'
import { useSignedImageUrl } from '../hooks/useSignedImageUrl'
import { MultiPageUpload } from './MultiPageUpload'

// Profissional: páginas prontas da receita em formato de revista (capa,
// ingredientes, modo de fazer, informação nutricional, prato pronto...).

interface Props {
  contentId: string
  communityId: string
  profileId: string
}

function Thumb({ path }: { path: string }) {
  const { url } = useSignedImageUrl(path)
  return url ? <img src={url} alt="" className="rec-pages-thumb" loading="lazy" decoding="async" /> : <span className="rec-pages-thumb" />
}

export function RecipePagesEditor({ contentId, communityId, profileId }: Props) {
  const { pages, addPages, removePage } = useRecipePages(contentId, communityId)
  const [error, setError] = useState<string | null>(null)

  async function handleRemove(id: string) {
    setError(null)
    const r = await removePage(id)
    if (r.error) setError(r.error)
  }

  return (
    <fieldset className="rec-pages-editor">
      <legend>Imagens da receita</legend>
      <p className="home-muted">
        Suba as imagens da receita na ordem: ingredientes, modo de fazer, informação nutricional e prato
        pronto (pode ser uma ou várias de uma vez). Elas entram inteiras, sem corte, no tamanho em que foram
        feitas, e aparecem assim no formato revista. A foto real do prato pronto (acima) é a imagem principal
        do card da receita.
      </p>
      <ol className="rec-pages-list">
        {pages.map((p, i) => (
          <li key={p.id}>
            <Thumb path={p.image_path} />
            <span>Página {i + 1}</span>
            <button type="button" className="auth-link" onClick={() => void handleRemove(p.id)}>
              Remover
            </button>
          </li>
        ))}
      </ol>
      <MultiPageUpload
        communityId={communityId}
        uid={profileId}
        label="Enviar páginas da receita (inteiras, sem cortar)"
        onUploaded={async (paths) => (await addPages(paths)).error}
      />
      {error && <p className="auth-error">{error}</p>}
    </fieldset>
  )
}
