import type { ReactNode } from 'react'
import { GUIAS, guiaPorSlug } from '../lib/passoAPasso'
import type { FiguraTipo, Guia } from '../lib/passoAPasso'

// Passo a passo do Círcula (01/12/2026): página com explicação bem devagar e uma figura em cada
// passo (um celular desenhado mostrando onde tocar). Aberta pelo botão do post "Passo a passo do
// Círcula" no Feed (a cada 2 dias, à meia-noite) ou pela Ajuda. Sem slug, mostra a lista de guias.

interface PassoAPassoPageProps {
  slug: string | null
  onSelect: (slug: string | null) => void
  onOpen: (nav: string) => void
}

const INK = '#3d2c24'
const ROSA = '#c9897a'
const CREME = '#fbf6ef'

function Dedo({ x, y }: { x: number; y: number }) {
  // mãozinha apontando (desenho simples), com o toque em volta
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle cx="0" cy="0" r="13" fill="none" stroke={ROSA} strokeWidth="2" opacity="0.7">
        <animate attributeName="r" values="9;16;9" dur="1.8s" repeatCount="indefinite" />
        <animate attributeName="opacity" values="0.8;0.1;0.8" dur="1.8s" repeatCount="indefinite" />
      </circle>
      <path
        d="M-3 2 V-14 a3.2 3.2 0 0 1 6.4 0 V-2 l1.5-0.4 a3 3 0 0 1 3.6 2.4 l0.2 0.8 a3 3 0 0 1 3.4 2.6 V12 a9 9 0 0 1-9 9 h-2 a9 9 0 0 1-7.6-4.2 L-12.5 8 a3 3 0 0 1 4.6-3.6 Z"
        transform="translate(4 18)"
        fill="#fff"
        stroke={INK}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </g>
  )
}

function Rotulo({ x, y, w, texto, destaque }: { x: number; y: number; w: number; texto?: string; destaque?: boolean }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height="26" rx="13" fill={destaque ? ROSA : '#efe4d8'} stroke={destaque ? INK : 'none'} strokeWidth="1.5" />
      {texto && (
        <text x={x + w / 2} y={y + 17.5} textAnchor="middle" fontSize="12.5" fontWeight="700" fill={destaque ? '#fff' : INK} fontFamily="system-ui, sans-serif">
          {texto.length > 18 ? `${texto.slice(0, 17)}…` : texto}
        </text>
      )}
    </g>
  )
}

/** O celular desenhado: moldura + conteúdo da cena. */
export function FiguraPasso({ tipo, rotulo }: { tipo: FiguraTipo; rotulo?: string }) {
  let cena: ReactNode
  switch (tipo) {
    case 'menu':
      cena = (
        <>
          <rect x="22" y="40" width="116" height="16" rx="5" fill="#efe4d8" />
          <rect x="22" y="64" width="116" height="40" rx="8" fill="#efe4d8" />
          <rect x="22" y="112" width="116" height="40" rx="8" fill="#efe4d8" />
          <rect x="16" y="178" width="128" height="34" rx="17" fill="#fff" stroke={INK} strokeWidth="1.5" />
          {[34, 58, 102, 126].map((cx) => (
            <circle key={cx} cx={cx} cy="195" r="6" fill="#d9c9b9" />
          ))}
          <rect x="68" y="182" width="24" height="26" rx="7" fill={ROSA} stroke={INK} strokeWidth="1.5" />
          <Rotulo x={30} y={146} w={100} texto={rotulo} destaque />
          <Dedo x={80} y={196} />
        </>
      )
      break
    case 'sino':
      cena = (
        <>
          <rect x="22" y="40" width="70" height="14" rx="5" fill="#efe4d8" />
          <g transform="translate(118 46)">
            <path d="M-9 6 a9 9 0 0 1 18 0 v4 l3 4 h-24 l3-4 Z" fill="none" stroke="#141110" strokeWidth="2.4" strokeLinejoin="round" />
            <path d="M-3 16 a3 3 0 0 0 6 0" fill="none" stroke="#141110" strokeWidth="2.2" />
            {rotulo && (
              <>
                <circle cx="9" cy="-6" r="7" fill="#d64545" />
                <text x="9" y="-2" textAnchor="middle" fontSize="9" fontWeight="800" fill="#fff" fontFamily="system-ui, sans-serif">
                  {rotulo}
                </text>
              </>
            )}
          </g>
          <rect x="22" y="76" width="116" height="44" rx="8" fill="#efe4d8" />
          <rect x="22" y="128" width="116" height="44" rx="8" fill="#efe4d8" />
          <Dedo x={118} y={52} />
        </>
      )
      break
    case 'digitar':
      cena = (
        <>
          <rect x="22" y="44" width="80" height="12" rx="4" fill="#efe4d8" />
          <rect x="20" y="70" width="120" height="38" rx="8" fill="#fff" stroke={INK} strokeWidth="1.8" />
          <text x="30" y="94" fontSize="12.5" fontWeight="600" fill={INK} fontFamily="system-ui, sans-serif">
            {(rotulo ?? '').length > 16 ? `${(rotulo ?? '').slice(0, 15)}…` : rotulo}
          </text>
          <rect x={30 + Math.min((rotulo ?? '').length, 16) * 6.6} y="82" width="2" height="16" fill={ROSA}>
            <animate attributeName="opacity" values="1;0;1" dur="1s" repeatCount="indefinite" />
          </rect>
          <rect x="20" y="124" width="120" height="12" rx="4" fill="#efe4d8" />
          {/* tecladinho */}
          <rect x="14" y="152" width="132" height="60" rx="6" fill="#e6dbcf" />
          {Array.from({ length: 3 }).map((_, r) =>
            Array.from({ length: 8 }).map((__, c) => (
              <rect key={`${r}-${c}`} x={19 + c * 16} y={157 + r * 17} width="13" height="13" rx="3" fill="#fff" />
            )),
          )}
        </>
      )
      break
    case 'lista':
      cena = (
        <>
          {[0, 1, 2, 3].map((i) => (
            <g key={i}>
              <rect x="20" y={44 + i * 40} width="120" height="32" rx="8" fill={i === 1 ? '#fff' : '#efe4d8'} stroke={i === 1 ? INK : 'none'} strokeWidth="1.8" />
              <circle cx="36" cy={60 + i * 40} r="7" fill={i === 1 ? ROSA : '#d9c9b9'} />
              {i === 1 ? (
                <text x="50" y={64.5 + i * 40} fontSize="12" fontWeight="700" fill={INK} fontFamily="system-ui, sans-serif">
                  {(rotulo ?? '').length > 13 ? `${(rotulo ?? '').slice(0, 12)}…` : rotulo}
                </text>
              ) : (
                <rect x="50" y={56 + i * 40} width="70" height="8" rx="4" fill="#d9c9b9" />
              )}
            </g>
          ))}
          <Dedo x={112} y={94} />
        </>
      )
      break
    case 'grafico':
      cena = (
        <>
          <rect x="22" y="40" width="80" height="12" rx="4" fill="#efe4d8" />
          <rect x="18" y="62" width="124" height="104" rx="10" fill="#fff" stroke={INK} strokeWidth="1.5" />
          {[38, 62, 48, 80, 70].map((h, i) => (
            <rect key={i} x={32 + i * 21} y={152 - h} width="14" height={h} rx="3" fill={i === 3 ? ROSA : '#e3cfc0'} />
          ))}
          <Rotulo x={30} y={178} w={100} texto={rotulo} destaque />
        </>
      )
      break
    case 'pronto':
      cena = (
        <>
          <circle cx="80" cy="104" r="40" fill="#e3f0e3" stroke="#4f9a5b" strokeWidth="3" />
          <path d="M62 105 l12 12 l24 -26" fill="none" stroke="#4f9a5b" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          {rotulo && <Rotulo x={30} y={164} w={100} texto={rotulo} destaque />}
        </>
      )
      break
    default:
      // 'tocar': um card/botão em destaque com o dedo
      cena = (
        <>
          <rect x="22" y="40" width="70" height="12" rx="4" fill="#efe4d8" />
          <rect x="20" y="62" width="56" height="56" rx="10" fill="#efe4d8" />
          <rect x="84" y="62" width="56" height="56" rx="10" fill="#efe4d8" />
          <rect x="16" y="126" width="128" height="50" rx="12" fill={ROSA} stroke={INK} strokeWidth="2" />
          <text x="80" y="156" textAnchor="middle" fontSize="13.5" fontWeight="800" fill="#fff" fontFamily="system-ui, sans-serif">
            {(rotulo ?? 'Toque aqui').length > 16 ? `${(rotulo ?? '').slice(0, 15)}…` : rotulo ?? 'Toque aqui'}
          </text>
          <rect x="20" y="186" width="120" height="22" rx="6" fill="#efe4d8" />
          <Dedo x={118} y={156} />
        </>
      )
  }
  return (
    <svg className="pap-figura" viewBox="0 0 160 240" role="img" aria-hidden="true">
      <rect x="4" y="4" width="152" height="232" rx="24" fill={CREME} stroke={INK} strokeWidth="3" />
      <rect x="62" y="14" width="36" height="6" rx="3" fill={INK} opacity="0.75" />
      {cena}
    </svg>
  )
}

function GuiaView({ guia, onBack, onOpen }: { guia: Guia; onBack: () => void; onOpen: (nav: string) => void }) {
  return (
    <article className="pap-guia">
      <button type="button" className="pap-voltar" onClick={onBack}>
        ‹ Todos os passo a passo
      </button>
      <header className="pap-guia-head">
        <span className="pap-emoji" aria-hidden="true">
          {guia.emoji}
        </span>
        <h2>{guia.titulo}</h2>
        <p>{guia.resumo}</p>
      </header>
      <ol className="pap-passos">
        {guia.passos.map((p, i) => (
          <li key={i} className="pap-passo">
            <FiguraPasso tipo={p.figura} rotulo={p.rotulo} />
            <div className="pap-passo-texto">
              <span className="pap-num">Passo {i + 1}</span>
              <p>{p.texto}</p>
            </div>
          </li>
        ))}
      </ol>
      {guia.dica && (
        <p className="pap-dica">
          <strong>Dica:</strong> {guia.dica}
        </p>
      )}
      {guia.nav !== 'inicio' && (
        <button type="button" className="pap-abrir" onClick={() => onOpen(guia.nav)}>
          Abrir agora →
        </button>
      )}
    </article>
  )
}

export function PassoAPassoPage({ slug, onSelect, onOpen }: PassoAPassoPageProps) {
  const guia = guiaPorSlug(slug)
  if (guia) return <GuiaView guia={guia} onBack={() => onSelect(null)} onOpen={onOpen} />
  return (
    <section className="pap-lista">
      <header className="pap-guia-head">
        <span className="pap-emoji" aria-hidden="true">
          📖
        </span>
        <h2>Passo a passo do Círcula</h2>
        <p>Explicações com calma e com figuras. Toque no assunto que quer aprender.</p>
      </header>
      <ul>
        {GUIAS.map((g) => (
          <li key={g.slug}>
            <button type="button" className="pap-item" onClick={() => onSelect(g.slug)}>
              <span className="pap-item-emoji" aria-hidden="true">
                {g.emoji}
              </span>
              <span className="pap-item-texto">
                <strong>{g.titulo}</strong>
                <small>{g.resumo}</small>
              </span>
              <span aria-hidden="true">›</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
