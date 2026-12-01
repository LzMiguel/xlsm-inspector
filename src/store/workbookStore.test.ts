import { beforeEach, describe, expect, it } from 'vitest'

import type {
  ExtractionResult,
  VbaComponent,
  WorkbookSummary,
} from '../types/models'
import { useWorkbookStore } from './workbookStore'

const summary: WorkbookSummary = {
  path: 'C:\\x\\a.xlsm',
  file_name: 'a.xlsm',
  size_bytes: 10,
  has_vba: true,
  sheets: [
    { name: 'A', rows: 2, cols: 1, tables: [] },
    { name: 'B', rows: 1, cols: 1, tables: [] },
  ],
  vba: [],
  queries: [],
  connections: [],
  pq_unreadable: false,
}

const comp = (name: string): VbaComponent => ({
  name,
  kind: 'Module',
  code: '',
  line_count: 0,
  procedures: [],
})
const result = (names: string[]): ExtractionResult => ({
  sheets: [],
  vba: names.map(comp),
  warnings: [],
  power_query: { queries: [], connections: [] },
})

const s = () => useWorkbookStore.getState()

describe('workbookStore', () => {
  beforeEach(() => {
    s().reset()
    s().setTab('summary') // a guia é lembrada entre arquivos
  })

  it('lembra só as preferências da interface, inclusive após novo arquivo', () => {
    s().setTab('vba')
    s().setSectionOpen('Tabelas', false)
    s().setSummary(summary)
    s().startLoading('outro.xlsx')
    expect(s().tab).toBe('vba')
    const saved = JSON.parse(localStorage.getItem('ui-memory') ?? '{}').state
    expect(Object.keys(saved).sort()).toEqual([
      'closedSections',
      'exportPrefs',
      'scope',
      'tab',
      'wrap',
    ])
    expect(saved.closedSections).toEqual(['Tabelas'])
    s().setSectionOpen('Tabelas', true)
    expect(s().closedSections).toEqual([])
  })

  it('memória antiga ou incompleta mantém os padrões que faltam', async () => {
    localStorage.setItem(
      'ui-memory',
      JSON.stringify({ version: 0, state: { exportPrefs: { splitOn: true } } }),
    )
    await useWorkbookStore.persist.rehydrate()
    expect(s().exportPrefs).toMatchObject({ splitOn: true, format: 'compiled' })
    s().setExportPrefs({ splitOn: false })
  })

  it('marca todas as abas ao receber o resumo', () => {
    s().startLoading('C:\\x\\a.xlsm')
    expect(s().status).toBe('loading')
    s().setSummary(summary)
    expect(s().selectedSheets).toEqual(['A', 'B'])
    expect(s().status).toBe('ready')
  })

  it('alterna e marca/desmarca todas', () => {
    s().setSummary(summary)
    s().toggleSheet('A')
    expect(s().selectedSheets).toEqual(['B'])
    s().toggleSheet('A')
    expect(s().selectedSheets.sort()).toEqual(['A', 'B'])
    s().setAllSheets(false)
    expect(s().selectedSheets).toEqual([])
    s().setAllSheets(true)
    expect(s().selectedSheets).toEqual(['A', 'B'])
  })

  it('selecionando o primeiro componente e preservando a escolha ao reextrair', () => {
    s().setSummary(summary)
    s().startExtracting()
    s().setResult(result(['M1', 'M2']))
    expect(s().selectedComponent).toBe('M1')
    s().selectComponent('M2')
    s().setVba([comp('M2'), comp('M3')])
    expect(s().selectedComponent).toBe('M2')
    s().setVba([comp('M3')])
    expect(s().selectedComponent).toBe('M3')
  })

  it('desmarca itens e volta a marcar tudo em um novo arquivo', () => {
    s().toggleHidden('vba', 'M1')
    s().toggleHidden('queries', 'Q')
    s().toggleHidden('queries', 'Q')
    expect(s().hidden).toEqual({ vba: ['M1'], queries: [], connections: [] })
    s().startLoading('outro.xlsx')
    expect(s().hidden.vba).toEqual([])
  })

  it('novo arquivo descarta o resultado', () => {
    s().setSummary(summary)
    s().setResult(result(['M1']))
    s().startLoading('outro.xlsx')
    expect(s().result).toBeNull()
    expect(s().summary).toBeNull()
  })

  it('restaura a extração do cache: abas na ordem do arquivo, escopo e resultado', () => {
    s().setSummary(summary)
    s().loadCached({
      sheets: ['B'],
      scope: { kind: 'head', rows: 5 },
      result: result(['M1']),
    })
    expect(s().selectedSheets).toEqual(['B'])
    expect(s().scope).toEqual({ kind: 'head', rows: 5 })
    expect(s().result?.vba).toHaveLength(1)
    expect(s().selectedComponent).toBe('M1')
    expect(s().fromCache).toBe(true)
    expect(s().status).toBe('ready')
    s().startExtracting()
    expect(s().fromCache).toBe(false)
  })

  it('vai para a célula: abre a aba Células com o foco; trocar de aba limpa o foco', () => {
    s().setTab('diagnostics')
    s().goToCell({ sheet: 'A', cell: 'B2' })
    expect(s().tab).toBe('cells')
    expect(s().focus).toEqual({ sheet: 'A', cell: 'B2' })
    s().setTab('vba')
    expect(s().focus).toBeNull()
  })

  it('abre no resumo e vai para Células depois de ler', () => {
    expect(s().tab).toBe('summary')
    s().setResult(result([]))
    expect(s().tab).toBe('cells')
    s().setTab('diagnostics')
    s().setResult(result([]))
    expect(s().tab).toBe('diagnostics')
  })

  it('novo arquivo descarta o diagnóstico', () => {
    s().setDiagnostics({
      errors: [],
      error_count: 0,
      external_refs: [],
      external_count: 0,
      names: [],
      hidden_sheets: [],
      tables: [],
      pivots: [],
    })
    s().startLoading('outro.xlsx')
    expect(s().diagnostics).toBeNull()
  })

  it('erro zera o progresso e marca o status', () => {
    s().setProgress({ stage: 'cells', current: 1, total: 2, label: 'A' })
    s().setError({ code: 'CorruptedFile', message: 'x' })
    expect(s().status).toBe('error')
    expect(s().progress).toBeNull()
    expect(s().error?.code).toBe('CorruptedFile')
  })

  it('guarda os avisos do resultado', () => {
    s().setResult({
      ...result([]),
      warnings: [{ kind: 'MissingCache', sheet: 'A', count: 3, message: 'm' }],
    })
    expect(s().warnings).toHaveLength(1)
  })
})
