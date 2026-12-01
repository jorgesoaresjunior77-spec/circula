import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

// Natal no Início: neve calma pela tela (15/11 a 06/01) e as escolhas do fim da página.
// Sem 3D aqui de propósito: este arquivo entra na abertura do app e não pode puxar a biblioteca 3D.

export interface HomeDecor {
  hat_enabled: boolean
  hat_x: number
  hat_y: number
  hat_size: number
  hat_rotate: number
  snow_enabled: boolean
  /** Imagem do fim da página do Início: 1 (tom areia) ou 2 (cores originais). */
  end_image: 1 | 2
  /** Cor dos textos do fim da página (Termos de Uso até a última frase); null = cores do tema. */
  end_text_color: 'branco' | 'preto' | null
}

export const DEFAULT_DECOR: HomeDecor = { hat_enabled: true, hat_x: 70, hat_y: 55, hat_size: 16, hat_rotate: -12, snow_enabled: true, end_image: 1, end_text_color: null }

const CACHE = 'circula:home-decor:'

export function useHomeDecor(communityId: string | null) {
  const [decor, setDecor] = useState<HomeDecor>(() => {
    try {
      const raw = communityId ? localStorage.getItem(CACHE + communityId) : null
      return raw ? { ...DEFAULT_DECOR, ...(JSON.parse(raw) as Partial<HomeDecor>) } : DEFAULT_DECOR
    } catch {
      return DEFAULT_DECOR
    }
  })
  const refresh = useCallback(async () => {
    if (!communityId) return
    const { data } = await supabase
      .from('home_decor')
      .select('hat_enabled, hat_x, hat_y, hat_size, hat_rotate, snow_enabled, end_image, end_text_color')
      .eq('community_id', communityId)
      .maybeSingle()
    const next = data ? ({ ...DEFAULT_DECOR, ...(data as Partial<HomeDecor>) } as HomeDecor) : DEFAULT_DECOR
    for (const k of ['hat_x', 'hat_y', 'hat_size', 'hat_rotate'] as const) next[k] = Number(next[k])
    next.end_image = Number(next.end_image) === 2 ? 2 : 1
    next.end_text_color = next.end_text_color === 'branco' || next.end_text_color === 'preto' ? next.end_text_color : null
    setDecor(next)
    try {
      localStorage.setItem(CACHE + communityId, JSON.stringify(next))
    } catch {
      /* sem storage */
    }
  }, [communityId])
  useEffect(() => {
    void refresh()
  }, [refresh])
  const save = useCallback(
    async (next: HomeDecor) => {
      if (!communityId) return 'Sem comunidade.'
      const { error } = await supabase
        .from('home_decor')
        .upsert({ community_id: communityId, ...next, updated_at: new Date().toISOString() }, { onConflict: 'community_id' })
      if (error) return error.message
      await refresh()
      return null
    },
    [communityId, refresh],
  )
  return { decor, save }
}

/** Época de Natal: de 15 de novembro a 6 de janeiro. */
export function isChristmasSeason(now: Date = new Date()): boolean {
  const m = now.getMonth()
  const d = now.getDate()
  return (m === 10 && d >= 15) || m === 11 || (m === 0 && d <= 6)
}

// ---------------------------------------------------------------- neve fixa
interface Flake {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  a: number
}

/** Neve fixa e tranquila pela tela toda (sem sensor de movimento): começa assim que a membro entra. */
export function SnowGlobe({ enabled }: { enabled: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!enabled || !isChristmasSeason()) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    let reduced = false
    try {
      reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    } catch {
      /* ignore */
    }
    if (reduced) return
    const MAX = 46
    const flakes: Flake[] = []
    let raf = 0
    let last = performance.now()
    let acc = 0
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    function size() {
      canvas!.width = Math.round(window.innerWidth * dpr)
      canvas!.height = Math.round(window.innerHeight * dpr)
    }
    size()
    window.addEventListener('resize', size)

    function spawn(y?: number) {
      if (flakes.length >= MAX) return
      flakes.push({
        x: Math.random() * window.innerWidth,
        y: y ?? -8,
        vx: (Math.random() - 0.5) * 6,
        vy: 12 + Math.random() * 16,
        r: 1 + Math.random() * 2.2,
        a: 0.5 + Math.random() * 0.4,
      })
    }
    // já entra com alguns flocos espalhados, para não parecer que "liga" de repente
    for (let i = 0; i < 18; i++) spawn(Math.random() * window.innerHeight)

    function frame(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const W = window.innerWidth
      const H = window.innerHeight
      // um floco novo a cada ~0,45 s: neve bem calma
      acc += dt
      while (acc > 0.45) {
        acc -= 0.45
        spawn()
      }
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx!.clearRect(0, 0, W, H)
      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i]
        f.x += f.vx * dt + Math.sin(now / 1400 + i) * 0.18
        f.y += f.vy * dt
        if (f.y > H + 10) {
          flakes.splice(i, 1)
          continue
        }
        if (f.x < -10) f.x = W + 10
        if (f.x > W + 10) f.x = -10
        ctx!.beginPath()
        ctx!.fillStyle = `rgba(255,255,255,${f.a})`
        ctx!.shadowColor = 'rgba(120,100,90,0.35)'
        ctx!.shadowBlur = 2
        ctx!.arc(f.x, f.y, f.r, 0, Math.PI * 2)
        ctx!.fill()
      }
      raf = requestAnimationFrame(frame)
    }
    function onVisibility() {
      if (document.hidden) {
        if (raf) cancelAnimationFrame(raf)
        raf = 0
      } else if (!raf) {
        last = performance.now()
        raf = requestAnimationFrame(frame)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    raf = requestAnimationFrame(frame)
    return () => {
      if (raf) cancelAnimationFrame(raf)
      window.removeEventListener('resize', size)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [enabled])
  if (!enabled) return null
  return <canvas ref={canvasRef} className="snow-globe" aria-hidden="true" />
}

// ---------------------------------------------------------------- Painel
/** Painel → Fim da página: qual das duas imagens aparece no fim do Início. */
export function EndImageChoice({ communityId }: { communityId: string }) {
  const { decor, save } = useHomeDecor(communityId)
  const [msg, setMsg] = useState('')
  const pick = async (n: 1 | 2) => {
    const err = await save({ ...decor, end_image: n })
    setMsg(err ? `Não foi possível salvar: ${err}` : 'Salvo.')
  }
  const pickColor = async (c: 'branco' | 'preto' | null) => {
    const err = await save({ ...decor, end_text_color: c })
    setMsg(err ? `Não foi possível salvar: ${err}` : 'Salvo. A cor já aparece no Início.')
  }
  return (
    <div className="decor-admin" role="radiogroup" aria-label="Imagem do fim da página">
      <p className="home-muted">Qual imagem aparece agora no fim do Início:</p>
      <label className="decor-check">
        <input type="radio" name="end-image" checked={decor.end_image === 1} onChange={() => void pick(1)} /> Imagem 1 (em tom areia bem clarinho)
      </label>
      <label className="decor-check">
        <input type="radio" name="end-image" checked={decor.end_image === 2} onChange={() => void pick(2)} /> Imagem 2 (cores originais, para os temas do ano)
      </label>
      <p className="home-muted decor-subtitle">Cor das letras no fim da página (dos Termos de Uso até a última frase):</p>
      <div className="decor-color-row" role="radiogroup" aria-label="Cor das letras do fim da página">
        <label className="decor-check">
          <input type="radio" name="end-text-color" checked={decor.end_text_color === 'branco'} onChange={() => void pickColor('branco')} /> Branco (para imagem escura)
        </label>
        <label className="decor-check">
          <input type="radio" name="end-text-color" checked={decor.end_text_color === 'preto'} onChange={() => void pickColor('preto')} /> Preto (para imagem clara)
        </label>
        <label className="decor-check">
          <input type="radio" name="end-text-color" checked={decor.end_text_color === null} onChange={() => void pickColor(null)} /> Automático (cores do tema)
        </label>
      </div>
      {msg && <p className="home-muted">{msg}</p>}
    </div>
  )
}

export function HomeDecorManager({ communityId }: { communityId: string }) {
  const { decor, save } = useHomeDecor(communityId)
  const [draft, setDraft] = useState<HomeDecor | null>(null)
  const [msg, setMsg] = useState('')
  const d = draft ?? decor
  const set = (patch: Partial<HomeDecor>) => setDraft({ ...d, ...patch })
  return (
    <div className="decor-admin">
      <label className="decor-check">
        <input type="checkbox" checked={d.snow_enabled} onChange={(e) => set({ snow_enabled: e.target.checked })} /> Neve caindo devagar no app (15/11 a 06/01)
      </label>
      <button
        type="button"
        className="water-primary"
        onClick={async () => {
          const err = await save(d)
          setMsg(err ? `Não foi possível salvar: ${err}` : 'Salvo.')
          if (!err) setDraft(null)
        }}
      >
        Salvar
      </button>
      {msg && <p className="home-muted">{msg}</p>}
    </div>
  )
}
