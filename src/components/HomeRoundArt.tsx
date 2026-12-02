// Desenhos dos dois cards redondos da página inicial (02/12/2026), refeitos nas cores do Círcula a
// partir das referências enviadas: a Tabelinha (anel em 4 fases com lua, gota, sol e flor, e o útero
// no meio) e a Calculadora de Alimentos (prato-relógio com alimentos em volta).

const CREME = '#fbf4ec'
const TINTA = '#6e4d3f'
const ROSA = '#e7c2b5'
const ROSA_FORTE = '#c4776a'
const SALVIA = '#c9d6c6'
const SALVIA_FORTE = '#7f9a80'
const MOSTARDA = '#ecd3a4'
const MOSTARDA_FORTE = '#c99b52'
const AREIA = '#eadcc9'

function Folha({ x, y, r, cor }: { x: number; y: number; r: number; cor: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r})`} fill={cor}>
      <path d="M0 0 C 4 -6, 4 -14, 0 -20 C -4 -14, -4 -6, 0 0 Z" />
      <path d="M0 -2 V -19" stroke={CREME} strokeWidth="0.8" fill="none" opacity="0.7" />
    </g>
  )
}

function Ramo({ x, y, rot, cor }: { x: number; y: number; rot: number; cor: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <path d="M0 0 C 2 -14, 1 -26, -2 -38" stroke={cor} strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <Folha x={0} y={-8} r={-40} cor={cor} />
      <Folha x={1} y={-16} r={38} cor={cor} />
      <Folha x={0} y={-24} r={-38} cor={cor} />
      <Folha x={-1} y={-31} r={30} cor={cor} />
    </g>
  )
}

export function TabelinhaArt() {
  return (
    <svg viewBox="0 0 200 200" role="img" aria-hidden="true">
      <rect width="200" height="200" fill={CREME} />
      {/* anel fino de fora, com pontinhos */}
      <circle cx="100" cy="100" r="92" fill="none" stroke={AREIA} strokeWidth="1.5" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <circle key={a} cx={100 + 92 * Math.cos((a * Math.PI) / 180)} cy={100 + 92 * Math.sin((a * Math.PI) / 180)} r="2" fill={ROSA_FORTE} opacity="0.6" />
      ))}
      {/* 4 fases */}
      <path d="M100 100 L100 16 A84 84 0 0 1 184 100 Z" fill={ROSA} />
      <path d="M100 100 L184 100 A84 84 0 0 1 100 184 Z" fill={SALVIA} />
      <path d="M100 100 L100 184 A84 84 0 0 1 16 100 Z" fill={MOSTARDA} />
      <path d="M100 100 L16 100 A84 84 0 0 1 100 16 Z" fill={AREIA} />
      <circle cx="100" cy="100" r="84" fill="none" stroke={CREME} strokeWidth="3" />
      <path d="M100 16 V184 M16 100 H184" stroke={CREME} strokeWidth="3" />
      {/* lua (alto, à esquerda) */}
      <path d="M62 38 a10 10 0 1 0 9 15 a8 8 0 1 1 -9 -15 Z" fill={MOSTARDA_FORTE} />
      <Ramo x={48} y={88} rot={-8} cor={SALVIA_FORTE} />
      {/* gota (alto, à direita) */}
      <path d="M140 30 C 146 38, 149 43, 149 47 a9 9 0 0 1 -18 0 C 131 43, 134 38, 140 30 Z" fill={ROSA_FORTE} />
      <g transform="translate(152 66)">
        {[0, 72, 144, 216, 288].map((a) => (
          <ellipse key={a} cx="0" cy="-6" rx="4.5" ry="6.5" fill="#f3d9d0" stroke={ROSA_FORTE} strokeWidth="0.8" transform={`rotate(${a})`} />
        ))}
        <circle r="2.5" fill={MOSTARDA_FORTE} />
      </g>
      {/* sol (embaixo, à esquerda) */}
      <g transform="translate(52 128)" stroke={MOSTARDA_FORTE} strokeWidth="1.6" strokeLinecap="round" fill="none">
        <circle r="6" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
          <path key={a} d="M0 -10 V -13" transform={`rotate(${a})`} />
        ))}
      </g>
      <g transform="translate(66 160)">
        {[0, 72, 144, 216, 288].map((a) => (
          <ellipse key={a} cx="0" cy="-6" rx="5" ry="7" fill="#e9b97a" transform={`rotate(${a})`} />
        ))}
        <circle r="3" fill={MOSTARDA_FORTE} />
      </g>
      {/* espiral (embaixo, à direita) */}
      <g transform="translate(150 128)" fill="none" stroke={SALVIA_FORTE} strokeWidth="1.5">
        <circle r="9" />
        <circle r="5.5" />
        <circle r="2" fill={SALVIA_FORTE} />
      </g>
      <Ramo x={140} y={172} rot={20} cor={SALVIA_FORTE} />
      {/* centro com o útero */}
      <circle cx="100" cy="100" r="30" fill="#fffaf5" stroke={CREME} strokeWidth="3" />
      <g transform="translate(100 100)" fill="none" stroke={ROSA_FORTE} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M-8 -10 C -8 -2, -6 6, -3 9 V 15 H 3 V 9 C 6 6, 8 -2, 8 -10 C 4 -13, -4 -13, -8 -10 Z" fill="#f3d9d0" />
        <path d="M-8 -10 C -12 -12, -15 -11, -17 -7" />
        <path d="M8 -10 C 12 -12, 15 -11, 17 -7" />
        <circle cx="-19" cy="-4" r="3" fill="#f3d9d0" />
        <circle cx="19" cy="-4" r="3" fill="#f3d9d0" />
      </g>
    </svg>
  )
}

export function CalculadoraArt() {
  return (
    <svg viewBox="0 0 200 200" role="img" aria-hidden="true">
      <rect width="200" height="200" fill={CREME} />
      {/* prato */}
      <circle cx="100" cy="100" r="90" fill="#fffaf5" stroke={AREIA} strokeWidth="2" />
      <circle cx="100" cy="100" r="80" fill="none" stroke={AREIA} strokeWidth="1" />
      {/* relógio: meia noite (lua) e meio dia (sol) */}
      <circle cx="100" cy="100" r="46" fill="#fbefe4" stroke={TINTA} strokeWidth="2" />
      <path d="M100 54 A46 46 0 0 0 100 146 Z" fill="#efe1d6" />
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} d="M100 58 V63" stroke={TINTA} strokeWidth={i % 3 === 0 ? 2 : 1.2} transform={`rotate(${i * 30} 100 100)`} strokeLinecap="round" />
      ))}
      <path d="M77 101 a7 7 0 1 0 7 9 a5.5 5.5 0 1 1 -7 -9 Z" fill={TINTA} opacity="0.75" />
      <g transform="translate(124 104)" stroke={MOSTARDA_FORTE} strokeWidth="1.4" fill="none">
        <circle r="4" />
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <path key={a} d="M0 -6.5 V -8.5" transform={`rotate(${a})`} />
        ))}
      </g>
      <path d="M100 100 L83 86" stroke={TINTA} strokeWidth="3" strokeLinecap="round" />
      <path d="M100 100 L122 82" stroke={TINTA} strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="100" cy="100" r="3.5" fill={TINTA} />
      {/* alimentos em volta */}
      {/* abacate (alto à esquerda) */}
      <g transform="translate(62 34) rotate(-30)">
        <ellipse rx="13" ry="8" fill={SALVIA_FORTE} />
        <ellipse rx="10" ry="5.5" fill="#dfe6c4" />
      </g>
      {/* folhas */}
      <Folha x={98} y={36} r={-70} cor={SALVIA_FORTE} />
      {/* brócolis (alto à direita) */}
      <g transform="translate(132 30)" fill={SALVIA_FORTE}>
        <circle cx="-5" cy="0" r="6" />
        <circle cx="5" cy="-1" r="6" />
        <circle cx="0" cy="-6" r="6" />
        <rect x="-2" y="3" width="4" height="9" rx="2" fill="#a7b993" />
      </g>
      {/* salmão (direita) */}
      <g transform="translate(160 64) rotate(30)">
        <rect x="-11" y="-8" width="22" height="16" rx="4" fill="#e8a084" />
        <path d="M-7 -8 L-3 8 M0 -8 L4 8 M7 -8 L11 4" stroke="#f6d3c2" strokeWidth="1.4" />
      </g>
      {/* tomate (direita) */}
      <g transform="translate(170 106)">
        <circle r="10" fill={ROSA_FORTE} />
        <path d="M-3 -9 L0 -6 L3 -9" stroke={SALVIA_FORTE} strokeWidth="2" fill="none" />
        <circle cx="-3" cy="2" r="2" fill="#e9a397" />
      </g>
      {/* castanhas (embaixo à direita) */}
      <g transform="translate(150 150)">
        {[[-6, -2], [4, -5], [2, 6], [-4, 8]].map(([x, y], i) => (
          <ellipse key={i} cx={x} cy={y} rx="5" ry="3.4" fill="#c8a07a" transform={`rotate(${i * 40} ${x} ${y})`} />
        ))}
      </g>
      {/* abacate inteiro (embaixo) */}
      <g transform="translate(118 172)">
        <ellipse rx="14" ry="11" fill={SALVIA_FORTE} />
        <ellipse rx="10" ry="8" fill="#dfe6c4" />
        <circle r="4.5" fill="#a97a55" />
      </g>
      {/* aveia (embaixo à esquerda) */}
      <g transform="translate(76 168)">
        <circle r="11" fill="#fffaf5" stroke={AREIA} strokeWidth="1.5" />
        {Array.from({ length: 10 }, (_, i) => (
          <ellipse key={i} cx={((i * 37) % 13) - 6} cy={((i * 23) % 11) - 5} rx="2" ry="1.3" fill="#c8a07a" />
        ))}
      </g>
      {/* mirtilos (esquerda) */}
      <g fill="#8d8aa6">
        <circle cx="32" cy="136" r="4.5" />
        <circle cx="41" cy="140" r="4.5" />
        <circle cx="35" cy="145" r="4.5" />
      </g>
      {/* laranja (esquerda) */}
      <g transform="translate(30 100)">
        <circle r="13" fill={MOSTARDA_FORTE} />
        <circle r="10" fill={MOSTARDA} />
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <path key={a} d="M0 0 V -9" stroke={MOSTARDA_FORTE} strokeWidth="1" transform={`rotate(${a})`} />
        ))}
      </g>
      {/* noz (alto à esquerda) */}
      <g transform="translate(40 66)">
        <circle r="8" fill="#c8a07a" />
        <path d="M-5 -3 C -2 0, 2 -4, 5 -1 M-5 3 C -2 1, 2 5, 5 2" stroke="#a97a55" strokeWidth="1.2" fill="none" />
      </g>
      <Folha x={52} y={150} r={-140} cor={SALVIA_FORTE} />
    </svg>
  )
}
