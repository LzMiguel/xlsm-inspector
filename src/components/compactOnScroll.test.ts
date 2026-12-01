import { describe, expect, it } from 'vitest'

import { compactOnScroll, isAtTop } from './compactOnScroll'

const at = (scrollTop: number, scrollHeight: number) =>
  compactOnScroll({ scrollTop, scrollHeight, clientHeight: 400 })

describe('compactOnScroll', () => {
  it('compacta ao rolar e volta no topo', () => {
    expect(at(50, 1000)).toBe(true)
    expect(at(0, 1000)).toBe(false)
  })

  it('ignora pouca folga e elemento sem rolagem vertical', () => {
    expect(at(50, 500)).toBeNull()
    expect(at(0, 400)).toBeNull()
  })

  it('só está no topo se nenhum ancestral estiver rolado', () => {
    const root = { scrollTop: 0, parentElement: null }
    const list = { scrollTop: 30, parentElement: root }
    expect(isAtTop({ scrollTop: 0, parentElement: list }, root)).toBe(false)
    expect(isAtTop({ scrollTop: 0, parentElement: root }, root)).toBe(true)
  })
})
