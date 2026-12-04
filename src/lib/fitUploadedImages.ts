// Rede de proteção para imagens enviadas pelo Painel (Storage do Supabase).
//
// O recortador já salva cada imagem no formato exato do espaço, então ela
// aparece igual ao que foi enquadrado. Mas imagens antigas (enviadas antes do
// recortador, ou para um espaço que mudou de formato) não batem com o espaço,
// e o `object-fit: cover` cortava as bordas. Aqui, quando o formato da imagem
// difere do espaço, ela passa a aparecer inteira (`img-fit-whole`, contain),
// sem cortar nem esticar. Ficam de fora círculos (avatares), miniaturas e
// fundos de tela cheia, onde preencher é o certo.

const STORAGE_MARK = '/storage/v1/object/'
/** Diferença de formato tolerada (~6%) antes de trocar para "inteira". */
const TOLERANCE = 0.06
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
  if (!img.currentSrc.includes(STORAGE_MARK) || !img.naturalWidth) return
  if (img.closest('.cropper-frame, [data-fit-keep]')) return
  // Lê o encaixe original (sem a classe), para reavaliar quando a tela muda.
  const had = img.classList.contains(FIT_CLASS)
  if (had) img.classList.remove(FIT_CLASS)
  const fit = getComputedStyle(img).objectFit
  const w = img.clientWidth
  const h = img.clientHeight
  let whole = false
  if (fit === 'cover' && w >= 48 && h >= 48) {
    const fullScreen = w >= window.innerWidth * 0.95 && h >= window.innerHeight * 0.6
    const round = isRound(img, w, h) || (img.parentElement ? isRound(img.parentElement, w, h) : false)
    whole = !fullScreen && !round && shouldShowWhole({ w: img.naturalWidth, h: img.naturalHeight }, { w, h })
  }
  if (whole) img.classList.add(FIT_CLASS)
}

export function startFitUploadedImages() {
  if (typeof document === 'undefined') return
  // `load` não sobe na árvore, mas passa pela fase de captura do document.
  document.addEventListener(
    'load',
    (e) => {
      const t = e.target
      if (t instanceof HTMLImageElement) check(t)
    },
    true,
  )
  let timer = 0
  window.addEventListener('resize', () => {
    window.clearTimeout(timer)
    timer = window.setTimeout(() => {
      document.querySelectorAll<HTMLImageElement>(`img[src*="${STORAGE_MARK}"]`).forEach(check)
    }, 200)
  })
}
