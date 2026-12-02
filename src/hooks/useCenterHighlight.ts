import { useEffect } from 'react'
import type { RefObject } from 'react'

/**
 * Linha fina no meio da tela (01/12/2026): o card de uma faixa que passa por ela ganha a classe
 * `centerClass` (fica em evidência). Medido a cada rolagem, um quadro por vez.
 * Usado nos cards de Hoje (antes ficava nos Círculos).
 */
export function useCenterHighlight(
  viewportRef: RefObject<HTMLElement | null>,
  itemSelector: string,
  centerClass: string,
  deps: unknown[],
): void {
  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    let raf: number | null = null
    let current: Element | null = null
    const update = () => {
      raf = null
      const box = viewport.getBoundingClientRect()
      const mid = box.left + box.width / 2
      let best: Element | null = null
      let bestDist = Infinity
      viewport.querySelectorAll(itemSelector).forEach((el) => {
        const r = el.getBoundingClientRect()
        const d = Math.abs(r.left + r.width / 2 - mid)
        if (d < bestDist) {
          bestDist = d
          best = el
        }
      })
      if (best !== current) {
        current?.classList.remove(centerClass)
        ;(best as Element | null)?.classList.add(centerClass)
        current = best
      }
    }
    const schedule = () => {
      if (raf === null) raf = requestAnimationFrame(update)
    }
    schedule()
    viewport.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      if (raf !== null) cancelAnimationFrame(raf)
      viewport.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      current?.classList.remove(centerClass)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewportRef, itemSelector, centerClass, ...deps])
}
