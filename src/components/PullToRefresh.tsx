import { useEffect, useRef, useState } from 'react'

// Puxar para atualizar (01/12/2026), como nos outros apps: no alto da página, puxe a tela para
// baixo com o dedo e solte — o app recarrega e volta para a mesma tela. O app desliga a rolagem
// elástica do navegador (overscroll-behavior none), por isso o gesto é feito aqui.
// Não atrapalha as faixas que andam para o lado (gesto mais horizontal é ignorado), nem janelas
// e listas com rolagem própria (só vale quando nada acima do dedo está rolado).

export const PULL_NAV_KEY = 'circula:pull-nav'
const LIMITE = 64 // px (já com o amortecimento) para valer
const MAXIMO = 120

function algoRolado(alvo: EventTarget | null): boolean {
  let el = alvo instanceof Element ? alvo : null
  while (el && el !== document.body) {
    if (el.scrollTop > 0) return true
    if (el instanceof HTMLElement && el.closest('[role="dialog"], [aria-modal="true"], input, textarea, select, [contenteditable="true"]') === el) return true
    el = el.parentElement
  }
  return false
}

export function PullToRefresh({ navKey }: { navKey: string }) {
  const [puxado, setPuxado] = useState(0)
  const [atualizando, setAtualizando] = useState(false)
  const navRef = useRef(navKey)
  navRef.current = navKey

  useEffect(() => {
    let inicioY: number | null = null
    let inicioX = 0
    let ativo = false
    let distancia = 0

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || window.scrollY > 0 || document.documentElement.scrollTop > 0 || algoRolado(e.target)) {
        inicioY = null
        return
      }
      inicioY = e.touches[0].clientY
      inicioX = e.touches[0].clientX
      ativo = false
      distancia = 0
    }
    const onMove = (e: TouchEvent) => {
      if (inicioY === null) return
      const dy = e.touches[0].clientY - inicioY
      const dx = e.touches[0].clientX - inicioX
      if (!ativo) {
        if (Math.abs(dx) > Math.abs(dy) || dy < 8 || window.scrollY > 0) {
          if (Math.abs(dx) > 10 || dy < -4) inicioY = null
          return
        }
        ativo = true
      }
      distancia = Math.min(MAXIMO, Math.max(0, dy * 0.5))
      setPuxado(distancia)
    }
    const onEnd = () => {
      if (inicioY === null) return
      inicioY = null
      if (ativo && distancia >= LIMITE) {
        setAtualizando(true)
        setPuxado(LIMITE * 0.75)
        try {
          sessionStorage.setItem(PULL_NAV_KEY, navRef.current)
        } catch {
          /* sem sessionStorage: volta para o Início */
        }
        window.setTimeout(() => window.location.reload(), 250)
      } else {
        setPuxado(0)
      }
      ativo = false
      distancia = 0
    }

    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchmove', onMove, { passive: true })
    window.addEventListener('touchend', onEnd, { passive: true })
    window.addEventListener('touchcancel', onEnd, { passive: true })
    return () => {
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', onEnd)
    }
  }, [])

  if (puxado <= 0 && !atualizando) return null
  const pronto = atualizando || puxado >= LIMITE
  return (
    <div className="ptr" style={{ transform: `translate(-50%, ${Math.round(puxado)}px)` }} role="status" aria-live="polite">
      <span className={`ptr-bola${atualizando ? ' ptr-bola--gira' : ''}`} style={{ rotate: `${Math.round(puxado * 3)}deg` }} aria-hidden="true">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 12a8 8 0 1 1-2.34-5.66" />
          <path d="M20 4v5h-5" />
        </svg>
      </span>
      <span className="sr-only">{atualizando ? 'Atualizando…' : pronto ? 'Solte para atualizar' : 'Puxe para atualizar'}</span>
    </div>
  )
}

/** Tela salva antes de recarregar pelo gesto (lida uma vez só). */
export function readPullNav(): string | null {
  try {
    const v = sessionStorage.getItem(PULL_NAV_KEY)
    if (v) sessionStorage.removeItem(PULL_NAV_KEY)
    return v
  } catch {
    return null
  }
}
