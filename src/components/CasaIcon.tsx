/** Ícone da Minha Casa: uma casinha com porta e janela, no traço dos outros ícones do menu. */
export function CasaIcon({ size = 34 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3.5 11 12 4l8.5 7" />
      <path d="M5.5 9.5V20h13V9.5" />
      <path d="M10 20v-5h4v5" />
      <path d="M15.5 11.5h1.5v1.5h-1.5z" />
    </svg>
  )
}
