// Toda imagem do Círcula se adapta ao espaço que o app reserva para ela,
// sem ficar cortada, esticada ou para fora.
//
// O recortador já salva cada imagem enviada no formato exato do espaço,
// então ela aparece igual ao que foi enquadrado. Mas qualquer imagem cujo
// formato não bata com o espaço (imagens antigas, espaços que mudaram de
// formato, imagens do próprio app em telas de outro tamanho) seria cortada
// pelo `object-fit: cover` ou esticada pelo padrão (`fill`). Aqui, quando o
// formato difere, ela passa a aparecer inteira (`img-fit-whole`, contain).
// A conferência refaz sozinha quando o espaço muda de tamanho.
//
// Ficam de fora só: o recortador (onde a pessoa enquadra), molduras
// redondas (o círculo sempre arredonda os cantos) e o que tiver
// `data-fit-keep`.

/** Diferença de formato tolerada (~2,5%, invisível) antes de trocar para "inteira". */
const TOLERANCE = 0.025
const FIT_CLASS = 'img-fit-whole'

function isRound(el: Element, w: number, h: number): boolean {
  const r = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0
  return r >= Math.min(w, h) * 0.45
}

export function shouldShowWhole(natural: { w: number; h: number }, box: { w: number; h: number }): boolean {
  if (!natural.w || !natural.h || !box.w || !box.h) return false
  return Math.abs(Math.log(natural.w / natural.h / (box.w / box.h))) > TOLERANCE
}

function check(img: HTMLImageElement) {
  if (!img.naturalWidth || !img.isConnected) return
  if (img.closest('.cropper-frame, [data-fit-keep]')) return
  // Lê o encaixe original (sem a classe), para reavaliar quando o espaço muda.
  if (img.classList.contains(FIT_CLASS)) img.classList.remove(FIT_CLASS)
  const fit = getComputedStyle(img).objectFit
  if (fit !== 'cover' && fit !== 'fill') return // contain / scale-down / none já não cortam nem esticam
  const w = img.clientWidth
  const h = img.clientHeight
  if (w < 4 || h < 4) return
  const round = isRound(img, w, h) || (img.parentElement ? isRound(img.parentElement, w, h) : false)
  if (round) return
  if (shouldShowWhole({ w: img.naturalWidth, h: img.naturalHeight }, { w, h })) img.classList.add(FIT_CLASS)
}

export function startFitImages() {
  if (typeof document === 'undefined') return
  const watched = new WeakSet<HTMLImageElement>()
  const resize =
    typeof ResizeObserver === 'function'
      ? new ResizeObserver((entries) => {
          for (const e of entries) if (e.target instanceof HTMLImageElement) check(e.target)
        })
      : null
  const handle = (img: HTMLImageElement) => {
    check(img)
    if (resize && !watched.has(img)) {
      watched.add(img)
      resize.observe(img)
    }
  }
  // `load` não sobe na árvore, mas passa pela fase de captura do document.
  document.addEventListener(
    'load',
    (e) => {
      if (e.target instanceof HTMLImageElement) handle(e.target)
    },
    true,
  )
  // Imagens que já estavam carregadas (cache) antes deste ponto.
  const sweep = () => document.querySelectorAll('img').forEach((img) => img.complete && handle(img))
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', sweep)
  else sweep()
  if (!resize) {
    let timer = 0
    window.addEventListener('resize', () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => document.querySelectorAll('img').forEach(check), 200)
    })
  }
}
