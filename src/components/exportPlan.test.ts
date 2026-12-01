import { describe, expect, it } from 'vitest'

import {
  jsonRequest,
  markdownRequest,
  screenItem,
  splitTarget,
  suggestedName,
  type Choice,
} from './exportPlan'
import { NOTHING_HIDDEN } from './marks'

const choice: Choice = {
  summary: {
    path: 'a.xlsm',
    file_name: 'a.xlsm',
    size_bytes: 1,
    has_vba: true,
    sheets: [{ name: 'A', rows: 1, cols: 1, tables: [] }],
    vba: [{ name: 'M1', kind: 'Module', line_count: 1 }],
    queries: [],
    connections: [],
    pq_unreadable: false,
  },
  sheets: ['A'],
  hidden: NOTHING_HIDDEN,
  diagnostics: false,
  format: 'compiled',
  only: null,
}

describe('plano de exportação', () => {
  it('compilado é um .md; dividido vira .zip', () => {
    const one = markdownRequest(choice)
    expect(one?.targets.bundle).toBe(true)
    expect([one?.zip, one?.ext]).toEqual([false, 'md'])
    const parts = markdownRequest({ ...choice, splitTokens: 100 })
    expect([parts?.zip, parts?.ext]).toEqual([true, 'zip'])
  })

  it('separado grava em .zip só os tipos marcados', () => {
    const r = markdownRequest({
      ...choice,
      format: 'separate',
      hidden: { ...NOTHING_HIDDEN, vba: ['M1'] },
    })
    expect(r?.zip).toBe(true)
    expect(r?.targets).toMatchObject({
      cells_md: true,
      vba_md: false,
      power_query: false,
      bundle: false,
    })
  })

  it('sem nada marcado não há o que exportar', () => {
    const none = {
      ...choice,
      sheets: [],
      hidden: { ...NOTHING_HIDDEN, vba: ['M1'] },
    }
    expect(markdownRequest(none)).toBeNull()
    expect(jsonRequest(none)).toBeNull()
  })

  it('só o que está na tela ignora as marcas', () => {
    const only = { kind: 'vba' as const, name: 'M1' }
    expect(markdownRequest({ ...choice, only })?.items).toEqual({
      modules: ['M1'],
    })
    expect(jsonRequest({ ...choice, only })).toBeNull()
    expect(
      screenItem({
        tab: 'cells',
        viewedSheet: 'A',
        viewedQuery: null,
        selectedComponent: null,
        selectedSheets: ['A'],
        hidden: NOTHING_HIDDEN,
        result: { vba: [] },
      }),
    ).toEqual({ kind: 'sheet', name: 'A' })
  })

  it('sugere o nome e separa o caminho escolhido', () => {
    expect(
      suggestedName('{arquivo}_celulas', 'C:\\x\\a.xlsm', 'd', ['P/1']),
    ).toBe('a_celulas_P_1')
    expect(splitTarget('C:\\saida\\meu.MD', 'md')).toEqual({
      outDir: 'C:\\saida\\',
      name: 'meu',
      onExists: 'overwrite',
    })
    expect(splitTarget('C:\\meu.txt', 'md').onExists).toBe('suffix')
  })
})
