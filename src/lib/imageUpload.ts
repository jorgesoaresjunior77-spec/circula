// Preparo de imagens antes do upload: recusa formatos que não são de web
// (ex.: .dng/RAW de câmera, que já chegou a 25 MB no bucket) e reduz o resto
// para WebP de até 1600 px (nítido em tela de celular), o que corta o tráfego de saída do Supabase.

const MAX_INPUT_BYTES = 15 * 1024 * 1024
const MAX_SIDE = 1600
const WEBP_QUALITY = 0.85
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']

export function validateImageFile(file: { type: string; size: number }): string | null {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    return 'Use uma imagem JPG, PNG ou WebP.'
  }
  if (file.size > MAX_INPUT_BYTES) {
    return 'A imagem precisa ter no máximo 15 MB.'
  }
  return null
}

export function fitWithin(width: number, height: number, maxSide = MAX_SIDE) {
  const longest = Math.max(width, height)
  if (longest <= maxSide) return { width, height }
  const scale = maxSide / longest
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

// Canvas → arquivo. O Safari do iPhone não gera WebP: ele devolve PNG (pesado e,
// antes, rotulado como WebP), o que fazia a foto da publicação falhar no envio.
// Então: tenta WebP, e se o navegador não entregar WebP de verdade, usa JPEG.
export async function canvasToImageFile(canvas: HTMLCanvasElement, baseName: string, quality = 0.86): Promise<File | null> {
  const toBlob = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))
  let blob = await toBlob('image/webp')
  if (!blob || blob.type !== 'image/webp') blob = await toBlob('image/jpeg')
  if (!blob) return null
  const type = blob.type === 'image/webp' ? 'image/webp' : blob.type === 'image/png' ? 'image/png' : 'image/jpeg'
  const ext = type === 'image/webp' ? 'webp' : type === 'image/png' ? 'png' : 'jpg'
  return new File([blob], `${baseName}.${ext}`, { type })
}

// Devolve um WebP reduzido; se o navegador não conseguir (sem canvas, HEIC
// ilegível, etc.) ou se o resultado não ficar menor, devolve o arquivo original.
export async function compressImage(file: File): Promise<File> {
  try {
    if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return file
    const bitmap = await createImageBitmap(file)
    const { width, height } = fitWithin(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.drawImage(bitmap, 0, 0, width, height)
    bitmap.close?.()
    const base = file.name.replace(/\.[^.]+$/, '') || 'imagem'
    const out = await canvasToImageFile(canvas, base, WEBP_QUALITY)
    // se não ficou menor e o original já sobe (JPG/PNG/WebP), fica o original
    if (!out || (out.size >= file.size && UPLOADABLE_TYPES.includes(file.type))) return file
    return out
  } catch {
    return file
  }
}

// Cache de 1 ano nos uploads: o nome do arquivo leva timestamp (nunca se repete),
// então o navegador pode guardar a imagem sem rebaixar.
export const UPLOAD_CACHE_CONTROL = '31536000'
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024
const UPLOADABLE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

// Confere o arquivo JÁ preparado (depois de compressImage): HEIC que o navegador
// não conseguiu converter, ou resultado ainda acima de 5 MB, não sobe.
export function checkPreparedImage(file: { type: string; size: number }): string | null {
  if (!UPLOADABLE_TYPES.includes(file.type)) {
    return 'Não foi possível preparar essa imagem. Use JPG, PNG ou WebP.'
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return 'A imagem precisa ter no máximo 5 MB.'
  }
  return null
}
