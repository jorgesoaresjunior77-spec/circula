import { useEffect, useRef, useState } from 'react'
import { canvasToImageFile } from '../lib/imageUpload'

// Recortador simples: a pessoa arrasta para alinhar e usa o zoom; o
// resultado sai do tamanho exato do espaço (sem cortar errado depois).
// "Imagem inteira" encaixa a imagem toda na moldura, sem cortar nada: o
// espaço que sobra ganha a cor média da própria imagem (sem desfoque).
// O arquivo final nunca é maior que a parte da imagem original que
// aparece na moldura, para não esticar pixels.
interface ImageCropperProps {
  file: File
  /** largura / altura do recorte (1 = quadrado/redondo, 3 = banner). */
  aspect: number
  /** largura em pixels do arquivo final. */
  outputWidth: number
  round?: boolean
  title?: string
  onCancel: () => void
  onDone: (file: File) => void
}

const NUDGE = 14
/** Abaixo disso (pixels reais na largura da moldura) a imagem pode ficar sem nitidez. */
const LOW_RES_WIDTH = 600

/** Cor média da imagem, para preencher o espaço que sobra em "Imagem inteira". */
function averageColor(img: HTMLImageElement): string {
  try {
    const c = document.createElement('canvas')
    c.width = 16
    c.height = 16
    const ctx = c.getContext('2d')
    if (!ctx) return '#f4efe9'
    ctx.drawImage(img, 0, 0, 16, 16)
    const d = ctx.getImageData(0, 0, 16, 16).data
    let r = 0
    let g = 0
    let b = 0
    let n = 0
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 16) continue // transparente (ex.: logo PNG) não entra na média
      r += d[i]
      g += d[i + 1]
      b += d[i + 2]
      n++
    }
    if (!n) return '#ffffff'
    return `rgb(${Math.round(r / n)}, ${Math.round(g / n)}, ${Math.round(b / n)})`
  } catch {
    return '#f4efe9'
  }
}

export function ImageCropper({
  file,
  aspect,
  outputWidth,
  round = false,
  title = 'Ajustar imagem',
  onCancel,
  onDone,
}: ImageCropperProps) {
  const [src, setSrc] = useState<string | null>(null)
  const imgRef = useRef<HTMLImageElement | null>(null)
  const boxRef = useRef<HTMLDivElement | null>(null)
  const [zoom, setZoom] = useState(1)
  const [pos, setPos] = useState({ x: 0, y: 0 }) // deslocamento em px do frame
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null)
  // Zoom em que a imagem inteira cabe na moldura (1 quando o formato já bate).
  const [fitZoom, setFitZoom] = useState(1)
  const [fill, setFill] = useState('#f4efe9')

  useEffect(() => {
    const url = URL.createObjectURL(file)
    setSrc(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  // Tamanho exibido da imagem "cobrindo" o frame, antes do zoom.
  function metrics() {
    const box = boxRef.current
    const img = imgRef.current
    if (!box || !img || !img.naturalWidth) return null
    const bw = box.clientWidth
    const bh = box.clientHeight
    const base = Math.max(bw / img.naturalWidth, bh / img.naturalHeight)
    const w = img.naturalWidth * base * zoom
    const h = img.naturalHeight * base * zoom
    return { bw, bh, w, h, base }
  }

  function clamp(x: number, y: number) {
    const m = metrics()
    if (!m) return { x, y }
    const maxX = Math.max(0, (m.w - m.bw) / 2)
    const maxY = Math.max(0, (m.h - m.bh) / 2)
    return { x: Math.min(maxX, Math.max(-maxX, x)), y: Math.min(maxY, Math.max(-maxY, y)) }
  }

  useEffect(() => {
    setPos((p) => clamp(p.x, p.y))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom])

  function onPointerDown(e: React.PointerEvent) {
    drag.current = { x: e.clientX, y: e.clientY, px: pos.x, py: pos.y }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  function onPointerMove(e: React.PointerEvent) {
    if (!drag.current) return
    setPos(clamp(drag.current.px + e.clientX - drag.current.x, drag.current.py + e.clientY - drag.current.y))
  }
  function onPointerUp() {
    drag.current = null
  }

  // Botões de posição: levam a imagem para cima, baixo e lados, em passos pequenos.
  function nudge(dx: number, dy: number) {
    setPos((p) => clamp(p.x + dx, p.y + dy))
  }

  function reset() {
    setZoom(1)
    setPos({ x: 0, y: 0 })
  }

  function showWhole() {
    setZoom(fitZoom)
    setPos({ x: 0, y: 0 })
  }

  // Pixels reais da imagem que cabem na largura da moldura com o zoom atual.
  const box = boxRef.current
  const imgEl = imgRef.current
  const sourceWidth = box && imgEl && dims ? (box.clientWidth / (dims.w * zoom)) * imgEl.naturalWidth : null
  const lowRes = sourceWidth !== null && sourceWidth < LOW_RES_WIDTH
  const whole = zoom <= fitZoom + 0.001

  async function confirm() {
    const m = metrics()
    const img = imgRef.current
    if (!m || !img) return
    setBusy(true)
    // Largura final: a do espaço, mas nunca maior que os pixels reais que
    // aparecem na moldura (aumentar só deixaria a imagem borrada).
    const realW = (m.bw / m.w) * img.naturalWidth
    const outW = Math.max(1, Math.round(Math.min(outputWidth, realW)))
    const outH = Math.max(1, Math.round(outW / aspect))
    const canvas = document.createElement('canvas')
    canvas.width = outW
    canvas.height = outH
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      setBusy(false)
      return
    }
    // A moldura vira o arquivo: mesma posição e tamanho da imagem, em escala.
    const k = outW / m.bw
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    if (m.w < m.bw - 0.5 || m.h < m.bh - 0.5) {
      ctx.fillStyle = fill
      ctx.fillRect(0, 0, outW, outH)
    }
    const dx = (m.bw / 2 + pos.x - m.w / 2) * k
    const dy = (m.bh / 2 + pos.y - m.h / 2) * k
    ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight, dx, dy, m.w * k, m.h * k)
    const out = await canvasToImageFile(canvas, 'recorte')
    setBusy(false)
    if (!out) return
    onDone(out)
  }

  return (
    <div className="cropper-backdrop" role="dialog" aria-modal="true" aria-label={title}>
      <div className="cropper">
        <h3 className="cropper-title">{title}</h3>
        <p className="cropper-hint">
          Arraste a imagem para os lados e para cima/baixo, ou use os botões. O que aparece na moldura é o que será salvo.
        </p>
        <div
          ref={boxRef}
          className={`cropper-frame${round ? ' cropper-frame--round' : ''}`}
          style={{ aspectRatio: String(aspect), background: fill }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {src && (
            <img
              ref={imgRef}
              src={src}
              alt=""
              draggable={false}
              onLoad={(e) => {
                const box = boxRef.current
                const img = e.currentTarget
                setFill(averageColor(img))
                if (box) {
                  const sx = box.clientWidth / img.naturalWidth
                  const sy = box.clientHeight / img.naturalHeight
                  const base = Math.max(sx, sy)
                  const fz = Math.min(sx, sy) / base
                  setDims({ w: img.naturalWidth * base, h: img.naturalHeight * base })
                  setFitZoom(fz)
                  // Formato diferente do espaço: começa mostrando a imagem inteira (nada cortado).
                  setZoom(fz < 0.98 ? fz : 1)
                }
                setPos({ x: 0, y: 0 })
              }}
              style={{
                width: dims?.w,
                height: dims?.h,
                transform: `translate(calc(-50% + ${pos.x}px), calc(-50% + ${pos.y}px)) scale(${zoom})`,
              }}
            />
          )}
        </div>
        <label className="cropper-zoom">
          <span>Zoom</span>
          <input
            type="range"
            min={Math.min(1, fitZoom)}
            max={3}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
          />
        </label>
        <div className="cropper-nudge" role="group" aria-label="Posição da imagem">
          <button type="button" aria-label="Mover a imagem para cima" onClick={() => nudge(0, -NUDGE)}>↑</button>
          <button type="button" aria-label="Mover a imagem para a esquerda" onClick={() => nudge(-NUDGE, 0)}>←</button>
          <button type="button" aria-label="Mover a imagem para baixo" onClick={() => nudge(0, NUDGE)}>↓</button>
          <button type="button" aria-label="Mover a imagem para a direita" onClick={() => nudge(NUDGE, 0)}>→</button>
          <button type="button" className="cropper-reset" onClick={reset}>Centralizar</button>
        </div>
        {fitZoom < 0.98 && (
          <div className="cropper-modes" role="group" aria-label="Como a imagem ocupa o espaço">
            <button type="button" className={whole ? 'is-on' : ''} aria-pressed={whole} onClick={showWhole}>
              Imagem inteira
            </button>
            <button type="button" className={!whole && zoom >= 1 ? 'is-on' : ''} aria-pressed={!whole && zoom >= 1} onClick={reset}>
              Preencher o espaço
            </button>
          </div>
        )}
        {lowRes && (
          <p className="cropper-hint cropper-lowres">
            Esta imagem é pequena para este espaço e pode ficar sem nitidez no app. Se tiver, use uma versão maior.
          </p>
        )}
        <div className="cropper-actions">
          <button type="button" className="auth-link" onClick={onCancel}>
            Cancelar
          </button>
          <button type="button" className="profile-save-action" onClick={() => void confirm()} disabled={busy}>
            {busy ? 'Salvando...' : 'Usar esta imagem'}
          </button>
        </div>
      </div>
    </div>
  )
}
