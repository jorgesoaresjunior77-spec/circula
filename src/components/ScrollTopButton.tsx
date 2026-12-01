import { useEffect, useState } from 'react'

// Botões flutuantes (30/11/2026), em qualquer tela, depois de rolar a página:
//   • "Voltar": página anterior (só nas páginas internas);
//   • "Começo": volta ao topo da página atual.
export function ScrollTopButton({ onBack }: { onBack?: () => void }) {
  const [show, setShow] = useState(false)
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > 600)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  if (!show) return null
  return (
    <div className="scroll-float" role="group" aria-label="Navegação rápida">
      {onBack && (
        <button type="button" className="scroll-float-btn" onClick={onBack} aria-label="Voltar à página anterior">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m14 6-6 6 6 6" />
          </svg>
          <span>Voltar</span>
        </button>
      )}
      <button type="button" className="scroll-float-btn" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Voltar ao começo da página">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m6 14 6-6 6 6" />
        </svg>
        <span>Começo</span>
      </button>
    </div>
  )
}
