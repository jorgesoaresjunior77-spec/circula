import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { GUIAS, guiaPorSlug, slugDoLink } from './passoAPasso'

describe('Passo a passo do Círcula', () => {
  it('cada guia tem slug único, passos e texto do post', () => {
    const slugs = GUIAS.map((g) => g.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
    for (const g of GUIAS) {
      expect(g.passos.length).toBeGreaterThanOrEqual(3)
      expect(g.post.length).toBeLessThan(400)
      expect(`passo:${g.slug}`.length).toBeLessThanOrEqual(40)
    }
  })

  it('lê o link do botão do post', () => {
    expect(slugDoLink('passo:agua')).toBe('agua')
    expect(slugDoLink('passo')).toBe('')
    expect(slugDoLink('agua')).toBeNull()
    expect(guiaPorSlug('agua')?.nav).toBe('agua')
    expect(guiaPorSlug('nada')).toBeNull()
  })

  it('a função do banco posta os mesmos guias, na mesma ordem', () => {
    const sql = readFileSync(resolve(__dirname, '../../supabase/migrations/20261231290000_passo_a_passo_visitas_financas_nome.sql'), 'utf8')
    const doBanco = [...sql.matchAll(/^\s+\((\d+), '([a-z-]+)', /gm)].map((m) => m[2])
    expect(doBanco).toEqual(GUIAS.map((g) => g.slug))
  })
})
