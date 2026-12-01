import { Fragment, useEffect } from 'react'
import { m, inViewOnce, riseVariants, tapPress } from '../lib/motionKit'
import type { CircleWithMembers } from '../types/circle'
import { useSignedImageUrl } from '../hooks/useSignedImageUrl'
import { useDragCarousel, LOOP_EXTRA_COPIES } from '../hooks/useDragCarousel'
import { PlusIcon } from './icons'

// C3 — Círculos editoriais na comunidade.
//
// Os Círculos EXISTENTES da comunidade em foco apresentados como uma
// coleção editorial dentro da Home (logo depois da faixa de
// experiências da C2), não como um bloco de dashboard. A imagem é a
// capa escolhida pelo criador do Círculo (`circle.cover_image_url`,
// assinada pelo mesmo useSignedImageUrl do CircleCard). Sem capa, o
// card usa uma composição tipográfica — nunca uma imagem inventada.
//
// Correção dos cards de Círculos — os botões "Entrar"/"Sair" saíram do
// card: ele agora só abre a página daquele Círculo (CircleDetail),
// passando o id do círculo clicado (antes `onOpen` era genérico e
// sempre levava à lista). Seguir/deixar de seguir passou a viver
// inteiramente dentro do CircleDetail — mesmos handlers joinCircle/
// leaveCircle de sempre, só o lugar da ação mudou. A leitura/publicação
// de conteúdo continua condicionada a participar (CircleDetail decide
// isso, sem mudança de regra/RLS).
//
// Rolagem — mesmo useDragCarousel de <HomeExperienceStrip>: ciclo
// contínuo nos dois sentidos, arrasto de mouse, swipe nativo, sem
// autoplay.

interface HomeCirclesSectionProps {
  circles: CircleWithMembers[]
  /** Abre a página daquele círculo específico (CircleDetail). */
  onOpen: (circleId: string) => void
  /** Etapa 5 (evolução/experiência/gamificação) — abre o formulário de
   *  solicitação de um novo Círculo (CircleRequestForm). `undefined`
   *  omite o card "Novo Círculo" por completo (ex.: Master, que não
   *  participa de comunidade). */
  onRequestNewCircle?: () => void
  /** Capa do card "Novo Círculo" (já assinada), cadastrada no Painel. */
  newCircleCover?: string | null
  /** Pedidos aguardando (bolinha vermelha no card "Novo Círculo"). */
  newCircleBadge?: number
}

/** Card fixo "Novo Círculo" — mesma identidade visual/dimensão dos
 *  cards reais (reusa .circ-card-frame/.circ-card-text), só com um
 *  ícone de "+" no lugar da foto e abrindo o formulário de solicitação
 *  em vez de um Círculo existente. Nunca clonado pelo ciclo contínuo —
 *  fica de fora de `circles`, sempre o último item real da sequência
 *  (ver render abaixo). */
function NewCircleCard({
  onActivate,
  clone,
  cover,
  badge = 0,
}: {
  onActivate: () => void
  clone: boolean
  cover?: string | null
  badge?: number
}) {
  return (
    <li className="circ-card-item circ-card-item--pulse">
      <article className={`circ-card circ-card--new${cover ? ' circ-card--photo' : ''}`}>
        <div className="circ-card-frame">
          {cover && <img loading="lazy" decoding="async" src={cover} alt="" className="circ-card-photo" />}
          {!clone && badge > 0 && <span className="notif-dot" aria-label="Novidade" />}
          {!cover && (
            <span className="circ-card-new-icon" aria-hidden="true">
              <PlusIcon size={22} />
            </span>
          )}
          <button
            type="button"
            className="circ-card-open"
            onClick={onActivate}
            aria-label={clone ? undefined : 'Sugerir um novo círculo'}
            aria-hidden={clone ? true : undefined}
            tabIndex={clone ? -1 : undefined}
          />
          <div className="circ-card-text">
            <h3 className="circ-card-title">Novo Círculo</h3>
            <span className="circ-card-meta">Sugira um grupo</span>
          </div>
        </div>
      </article>
    </li>
  )
}

interface CircleGalleryCardProps {
  circle: CircleWithMembers
  index: number
  clone: boolean
  onOpen: (circleId: string) => void
}

function CircleGalleryCard({ circle, index, clone, onOpen }: CircleGalleryCardProps) {
  // Uma instância por card (hook não pode ir dentro de .map()) — mesmo
  // padrão do antigo HomeCircleTile / CircleCard.
  const { url: coverUrl } = useSignedImageUrl(circle.cover_image_url)

  const memberCount = circle.members.length
  const memberLabel = memberCount === 1 ? '1 mulher' : `${memberCount} mulheres`

  return (
    <li className="circ-card-item">
      <m.article
        className={`circ-card${coverUrl ? ' circ-card--photo' : ''}`}
        data-tint={index % 4}
        {...tapPress}
      >
        <div className="circ-card-frame">
          {coverUrl && <img loading="lazy" decoding="async" src={coverUrl} alt="" className="circ-card-photo" />}

          {/* Abrir ESTE círculo: link esticado sobre todo o card. */}
          <button
            type="button"
            className="circ-card-open"
            onClick={() => onOpen(circle.id)}
            aria-label={clone ? undefined : `Abrir círculo ${circle.name}`}
            aria-hidden={clone ? true : undefined}
            tabIndex={clone ? -1 : undefined}
          />

          <div className="circ-card-text">
            <h3 className="circ-card-title">{circle.name}</h3>
            <span className="circ-card-meta">{memberLabel}</span>
          </div>
        </div>
      </m.article>
    </li>
  )
}

export function HomeCirclesSection({
  circles,
  onOpen,
  onRequestNewCircle,
  newCircleCover,
  newCircleBadge = 0,
}: HomeCirclesSectionProps) {
  // +1 pelo card fixo "Novo Círculo" (quando presente) — precisa entrar
  // na contagem que decide se o ciclo contínuo liga (useDragCarousel
  // mede a largura real da sequência inteira; se o card novo ficasse de
  // fora da contagem, o hook não re-mediria ao ele aparecer/sumir).
  const itemCount = circles.length + (onRequestNewCircle ? 1 : 0)
  const { viewportRef, seqRef, loop, dragging } = useDragCarousel(itemCount)

  // Linha fina no meio da tela (01/12/2026): o card que passa por ela fica em
  // evidência (.circ-card-item--center). Medido a cada rolagem, um quadro por vez.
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
      viewport.querySelectorAll('.circ-card-item').forEach((el) => {
        const r = el.getBoundingClientRect()
        const d = Math.abs(r.left + r.width / 2 - mid)
        if (d < bestDist) {
          bestDist = d
          best = el
        }
      })
      if (best !== current) {
        current?.classList.remove('circ-card-item--center')
        ;(best as Element | null)?.classList.add('circ-card-item--center')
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
      current?.classList.remove('circ-card-item--center')
    }
  }, [viewportRef, itemCount, loop])

  if (itemCount === 0) return null

  // Poucos cards não passam da largura da tela e a esteira não teria como
  // girar: a sequência é repetida (cópias aria-hidden) até passar dela.
  const repeat = Math.max(1, Math.ceil(5 / Math.max(itemCount, 1)))

  const renderSeq = (clone: boolean, key?: string) => (
    <ul className="circ-seq" aria-hidden={clone || undefined} key={key} ref={clone ? undefined : seqRef}>
      {Array.from({ length: repeat }, (_, r) => (
        <Fragment key={`${key ?? 'real'}-${r}`}>{renderCards(clone || r > 0, `${key ?? 'real'}-${r}`)}</Fragment>
      ))}
    </ul>
  )

  const renderCards = (clone: boolean, key: string) => (
    <>
      {/* O card "Novo Círculo" abre a faixa: no fim ele ficava fora da tela
          assim que a comunidade tinha alguns círculos (a faixa rola na
          horizontal e no celular não anda sozinha). */}
      {onRequestNewCircle && (
        <NewCircleCard
          key={`new-circle-${key}`}
          onActivate={onRequestNewCircle}
          cover={newCircleCover}
          badge={newCircleBadge}
          clone={clone}
        />
      )}
      {circles.map((circle, index) => (
        <CircleGalleryCard
          key={`${circle.id}-${key}`}
          circle={circle}
          index={index}
          clone={clone}
          onOpen={onOpen}
        />
      ))}
    </>
  )

  return (
    <m.section className="circ-strip" aria-labelledby="circ-strip-title" {...inViewOnce} variants={riseVariants}>
      <h2 id="circ-strip-title" className="circ-strip-title">
        Círculos
      </h2>
      <div className="circ-viewport-wrap">
      <span className="circ-center-line" aria-hidden="true" />
      <div
        className={`circ-viewport exp-viewport--draggable${loop ? ' exp-viewport--looping' : ''}${dragging ? ' exp-viewport--dragging' : ''}`}
        ref={viewportRef}
      >
        <div className="circ-track">
          {renderSeq(false)}
          {loop &&
            Array.from({ length: LOOP_EXTRA_COPIES }, (_, copy) =>
              renderSeq(true, `copy-${copy}`),
            )}
        </div>
      </div>
      </div>
    </m.section>
  )
}
