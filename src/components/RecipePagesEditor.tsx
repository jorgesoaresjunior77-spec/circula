import { useEffect, useState } from 'react'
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

/** Formato das receitas da revista: vertical 9:16. */
const PAGE_RATIO = 9 / 16

/** Miniatura da página, com o tamanho real do arquivo e um aviso se não for 9:16. */
function PageThumb({ path, number }: { path: string; number: number }) {
  const { url } = useSignedImageUrl(path)
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null)

  useEffect(() => {
    if (!url) return
    let active = true
    const img = new Image()
    img.onload = () => {
      if (active) setDims({ w: img.naturalWidth, h: img.naturalHeight })
    }
    img.src = url
    return () => {
      active = false
    }
  }, [url])

  const off = dims ? Math.abs(dims.w / dims.h - PAGE_RATIO) / PAGE_RATIO > 0.04 : false
  return (
    <>
      {url ? (
        <img src={url} alt="" className="rec-pages-thumb" loading="lazy" decoding="async" />
      ) : (
        <span className="rec-pages-thumb" />
      )}
      <span>
        Página {number}
        {dims && (
          <small style={{ display: 'block', color: off ? '#b3261e' : undefined }}>
            {dims.w} × {dims.h} px{off ? ' · não está em 9:16 (foi cortada no envio); reenvie' : ' · 9:16'}
          </small>
        )}
      </span>
    </>
  )
}

export function RecipePagesEditor({ contentId, communityId, profileId }: Props) {
  const { pages, addPages, removePage } = useRecipePages(contentId, communityId)
  const [error, setError] = useState<string | null>(null)
  const [clearing, setClearing] = useState(false)

  async function handleRemove(id: string) {
    setError(null)
    const r = await removePage(id)
    if (r.error) setError(r.error)
  }

  async function handleRemoveAll() {
    if (!window.confirm('Remover todas as páginas desta receita? Depois você envia todas de novo, de uma vez.')) return
    setError(null)
    setClearing(true)
    for (const p of pages) {
      const r = await removePage(p.id)
      if (r.error) {
        setError(r.error)
        break
      }
    }
    setClearing(false)
  }

  return (
    <fieldset className="rec-pages-editor">
      <legend>Imagens da receita</legend>
      <p className="home-muted">
        Suba as imagens da receita na ordem: ingredientes, modo de fazer, informação nutricional e prato
        pronto (pode ser uma ou várias de uma vez). Elas entram inteiras, sem corte, no tamanho em que foram
        feitas (9:16), e aparecem assim no formato revista. A foto real do prato pronto (acima) é a imagem
        principal do card da receita.
      </p>
      <ol className="rec-pages-list">
        {pages.map((p, i) => (
          <li key={p.id}>
            <PageThumb path={p.image_path} number={i + 1} />
            <button type="button" className="auth-link" onClick={() => void handleRemove(p.id)} disabled={clearing}>
              Remover
            </button>
          </li>
        ))}
      </ol>
      {pages.length > 1 && (
        <button type="button" className="auth-link" onClick={() => void handleRemoveAll()} disabled={clearing}>
          {clearing ? 'Removendo…' : 'Remover todas as páginas'}
        </button>
      )}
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
