import { describe, expect, it } from 'vitest'
import { shouldShowWhole } from './fitUploadedImages'

describe('shouldShowWhole', () => {
  it('mantém quando o formato bate com o espaço', () => {
    expect(shouldShowWhole({ w: 800, h: 1200 }, { w: 120, h: 180 })).toBe(false)
    expect(shouldShowWhole({ w: 1600, h: 900 }, { w: 352, h: 200 })).toBe(false)
  })

  it('mostra inteira quando o formato é outro', () => {
    expect(shouldShowWhole({ w: 1600, h: 900 }, { w: 120, h: 180 })).toBe(true)
    expect(shouldShowWhole({ w: 1080, h: 1350 }, { w: 300, h: 300 })).toBe(true)
  })
})
