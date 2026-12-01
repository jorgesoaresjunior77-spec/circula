// Painel → Usuárias: agrupa por plano e, dentro de cada plano, por faixa de idade, em ordem alfabética.

export interface CommunityUser {
  profile_id: string
  full_name: string | null
  avatar_url: string | null
  birth_date: string | null
  plano: string
  plano_detalhe: string | null
  plano_ordem: number
  pediu_paciente: boolean
  joined_at: string | null
}

export const AGE_BANDS = ['Até 24 anos', '25 a 34 anos', '35 a 44 anos', '45 a 54 anos', '55 anos ou mais', 'Idade não informada'] as const

export function ageOn(birth: string | null, today: Date = new Date()): number | null {
  if (!birth) return null
  const [y, m, d] = birth.slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return null
  let age = today.getFullYear() - y
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age -= 1
  return age >= 0 && age < 130 ? age : null
}

export function ageBand(age: number | null): (typeof AGE_BANDS)[number] {
  if (age == null) return 'Idade não informada'
  if (age <= 24) return 'Até 24 anos'
  if (age <= 34) return '25 a 34 anos'
  if (age <= 44) return '35 a 44 anos'
  if (age <= 54) return '45 a 54 anos'
  return '55 anos ou mais'
}

const byName = (a: CommunityUser, b: CommunityUser) =>
  (a.full_name ?? '').localeCompare(b.full_name ?? '', 'pt-BR', { sensitivity: 'base' })

export interface PlanGroup {
  plano: string
  ordem: number
  total: number
  bands: { band: string; users: CommunityUser[] }[]
}

export function groupUsers(users: CommunityUser[], today: Date = new Date()): PlanGroup[] {
  const plans = new Map<string, PlanGroup>()
  for (const u of users) {
    let g = plans.get(u.plano)
    if (!g) {
      g = { plano: u.plano, ordem: u.plano_ordem, total: 0, bands: [] }
      plans.set(u.plano, g)
    }
    g.total += 1
    const band = ageBand(ageOn(u.birth_date, today))
    let b = g.bands.find((x) => x.band === band)
    if (!b) {
      b = { band, users: [] }
      g.bands.push(b)
    }
    b.users.push(u)
  }
  const out = [...plans.values()].sort((a, b) => a.ordem - b.ordem)
  for (const g of out) {
    g.bands.sort((a, b) => AGE_BANDS.indexOf(a.band as never) - AGE_BANDS.indexOf(b.band as never))
    for (const b of g.bands) b.users.sort(byName)
  }
  return out
}
