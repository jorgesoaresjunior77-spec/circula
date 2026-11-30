// Data digitada como texto (dd/mm/aaaa), sem o seletor do celular (que no iPhone vira uma roleta difícil
// de usar para datas antigas, como a de nascimento). Pedido de 30/11/2026.

/** Coloca as barras enquanto a pessoa digita: "01021990" -> "01/02/1990". */
export function maskDateText(input: string): string {
  const d = input.replace(/\D/g, '').slice(0, 8)
  if (d.length <= 2) return d
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`
}

/** "dd/mm/aaaa" -> "aaaa-mm-dd" (formato do banco), ou null se a data não existir ou estiver no futuro. */
export function dateTextToIso(text: string, now: Date = new Date()): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim())
  if (!m) return null
  const day = Number(m[1])
  const month = Number(m[2])
  const year = Number(m[3])
  if (year < 1900 || month < 1 || month > 12 || day < 1) return null
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCDate() !== day || date.getUTCMonth() !== month - 1) return null // ex.: 31/02
  if (date.getTime() > now.getTime()) return null
  return `${m[3]}-${m[2]}-${m[1]}`
}

/** "aaaa-mm-dd" -> "dd/mm/aaaa" (para mostrar o que já está salvo). */
export function isoToDateText(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '')
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}
