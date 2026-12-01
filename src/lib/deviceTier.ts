// Aparelhos mais fracos (pouca memória ou poucos núcleos) desenham o 3D com
// menos pixels: quase não muda a aparência e poupa bateria e travadas.
export function maxPixelRatio(): number {
  const nav = typeof navigator === 'undefined' ? null : (navigator as Navigator & { deviceMemory?: number })
  const weak = !!nav && ((nav.deviceMemory ?? 8) <= 4 || (nav.hardwareConcurrency ?? 8) <= 4)
  return weak ? 1.5 : 2
}

/** Falso onde não há WebGL (testes, aparelhos antigos): quem chama já começa na versão 2D.
 *  Fica aqui (e não em scene3d) para checar o WebGL sem baixar a biblioteca 3D na abertura do app. */
export function webglDisponivel(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as { WebGLRenderingContext?: unknown }).WebGLRenderingContext !== 'undefined'
}

export function prefersReduced(): boolean {
  try {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}
