// Banco falso em memória para testar as funções do servidor sem rede nem Supabase real.
// Imita só o pedaço da API do supabase-js usado pela nova cobrança: from().select/insert/update/upsert/delete
// com eq/neq/in/is/not/order/limit/gte e maybeSingle/single. Usado só em testes (vitest).

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>
type Filter = (r: Row) => boolean

let seq = 0
const newId = () => `id-${++seq}`

export function createFakeSupabase(seed: Record<string, Row[]> = {}) {
  const db: Record<string, Row[]> = {}
  for (const [t, rows] of Object.entries(seed)) db[t] = rows.map((r) => ({ ...r }))
  const table = (t: string) => (db[t] ??= [])

  function builder(t: string) {
    const filters: Filter[] = []
    let op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select'
    let payload: Row | Row[] | null = null
    let upsertOpts: { onConflict?: string; ignoreDuplicates?: boolean } = {}
    let wantRows = false
    let single: 'none' | 'maybe' | 'one' = 'none'
    let orderBy: { col: string; asc: boolean } | null = null
    let limitN: number | null = null

    const run = (): { data: unknown; error: unknown } => {
      const rows = table(t)
      let out: Row[] = []
      if (op === 'select') {
        out = rows.filter((r) => filters.every((f) => f(r)))
      } else if (op === 'insert') {
        const list = Array.isArray(payload) ? payload : [payload as Row]
        for (const r of list) {
          const row = { id: newId(), created_at: new Date().toISOString(), ...r }
          rows.push(row)
          out.push(row)
        }
      } else if (op === 'upsert') {
        const list = Array.isArray(payload) ? payload : [payload as Row]
        const keys = (upsertOpts.onConflict ?? 'id').split(',').map((k) => k.trim())
        for (const r of list) {
          const found = rows.find((x) => keys.every((k) => x[k] === r[k]))
          if (found) {
            if (!upsertOpts.ignoreDuplicates) Object.assign(found, r)
            out.push(found)
          } else {
            const row = { id: newId(), created_at: new Date().toISOString(), ...r }
            rows.push(row)
            out.push(row)
          }
        }
      } else if (op === 'update') {
        out = rows.filter((r) => filters.every((f) => f(r)))
        for (const r of out) Object.assign(r, payload)
      } else if (op === 'delete') {
        out = rows.filter((r) => filters.every((f) => f(r)))
        db[t] = rows.filter((r) => !out.includes(r))
      }
      if (orderBy) {
        const { col, asc } = orderBy
        out = [...out].sort((a, b) => (a[col] > b[col] ? 1 : a[col] < b[col] ? -1 : 0) * (asc ? 1 : -1))
      }
      if (limitN != null) out = out.slice(0, limitN)
      // como o Supabase de verdade: devolve cópias, nunca o próprio registro guardado
      const copies = out.map((r) => ({ ...r }))
      if (single !== 'none') return { data: copies[0] ?? null, error: single === 'one' && !copies[0] ? { message: 'no rows' } : null }
      if (op !== 'select' && !wantRows) return { data: null, error: null }
      return { data: copies, error: null }
    }

    const b: Row = {
      select: () => {
        if (op !== 'select') wantRows = true
        return b
      },
      insert: (p: Row | Row[]) => ((op = 'insert'), (payload = p), b),
      update: (p: Row) => ((op = 'update'), (payload = p), b),
      upsert: (p: Row | Row[], o: typeof upsertOpts = {}) => ((op = 'upsert'), (payload = p), (upsertOpts = o), b),
      delete: () => ((op = 'delete'), b),
      eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), b),
      neq: (c: string, v: unknown) => (filters.push((r) => r[c] !== v), b),
      in: (c: string, v: unknown[]) => (filters.push((r) => v.includes(r[c])), b),
      is: (c: string, v: unknown) => (filters.push((r) => (r[c] ?? null) === v), b),
      not: (c: string, _o: string, v: unknown) => (filters.push((r) => (r[c] ?? null) !== v), b),
      gte: (c: string, v: string) => (filters.push((r) => r[c] >= v), b),
      order: (col: string, o: { ascending?: boolean } = {}) => ((orderBy = { col, asc: o.ascending !== false }), b),
      limit: (n: number) => ((limitN = n), b),
      maybeSingle: () => ((single = 'maybe'), b),
      single: () => ((single = 'one'), b),
      then: (ok: (v: unknown) => unknown, err?: (e: unknown) => unknown) => Promise.resolve(run()).then(ok, err),
    }
    return b
  }

  return { client: { from: (t: string) => builder(t) }, db: () => db }
}
