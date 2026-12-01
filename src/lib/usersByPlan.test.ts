import { describe, expect, it } from 'vitest'
import { ageBand, ageOn, groupUsers, type CommunityUser } from './usersByPlan'

const u = (full_name: string, plano: string, plano_ordem: number, birth_date: string | null): CommunityUser => ({
  profile_id: full_name,
  full_name,
  avatar_url: null,
  birth_date,
  plano,
  plano_detalhe: null,
  plano_ordem,
  pediu_paciente: false,
  joined_at: null,
})

describe('usersByPlan', () => {
  const hoje = new Date(2026, 11, 1)

  it('calcula a idade considerando o aniversário', () => {
    expect(ageOn('1990-12-01', hoje)).toBe(36)
    expect(ageOn('1990-12-02', hoje)).toBe(35)
    expect(ageOn(null, hoje)).toBeNull()
    expect(ageBand(null)).toBe('Idade não informada')
    expect(ageBand(24)).toBe('Até 24 anos')
    expect(ageBand(55)).toBe('55 anos ou mais')
  })

  it('agrupa por plano, depois por idade, em ordem alfabética', () => {
    const g = groupUsers(
      [
        u('Zuleica', 'Premium', 2, '1980-01-01'),
        u('Ana', 'Sem plano', 5, null),
        u('Bia', 'Premium', 2, '1985-05-05'),
        u('Carla', 'Premium', 2, '2005-01-01'),
        u('Mai', 'Acesso grátis', 1, null),
      ],
      hoje,
    )
    expect(g.map((x) => x.plano)).toEqual(['Acesso grátis', 'Premium', 'Sem plano'])
    const premium = g[1]
    expect(premium.total).toBe(3)
    expect(premium.bands.map((b) => b.band)).toEqual(['Até 24 anos', '35 a 44 anos', '45 a 54 anos'])
    expect(premium.bands[1].users.map((x) => x.full_name)).toEqual(['Bia'])
  })
})
