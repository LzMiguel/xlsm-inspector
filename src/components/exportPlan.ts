import type { PreviewTab } from '../store/workbookStore'
import type {
  ExportTargets,
  FileNames,
  ItemFilter,
  VbaComponent,
  WorkbookSummary,
} from '../types/models'
import { itemsFilter, visible, type Hidden } from './marks'

/** O que a guia aberta está mostrando. */
export interface ScreenItem {
  kind: 'sheet' | 'vba' | 'query'
  name: string
}

export interface Choice {
  summary: WorkbookSummary
  sheets: string[]
  hidden: Hidden
  diagnostics: boolean
  format: 'compiled' | 'separate'
  splitTokens?: number
  /** Quando presente, exporta só este item e ignora as marcas. */
  only: ScreenItem | null
}

export interface ExportRequest {
  targets: ExportTargets
  sheets: string[]
  items: ItemFilter
  zip: boolean
  splitTokens?: number
  /** Padrão de nome (Configurações) que serve de sugestão. */
  nameKey: keyof FileNames
  ext: 'md' | 'json' | 'zip'
}

const NOTHING: ExportTargets = {
  json: false,
  cells_md: false,
  vba_md: false,
  power_query: false,
  bundle: false,
  diagnostics: false,
}

export function screenItem(state: {
  tab: PreviewTab
  viewedSheet: string | null
  viewedQuery: string | null
  selectedComponent: string | null
  selectedSheets: string[]
  hidden: Hidden
  result: { vba: VbaComponent[] } | null
}): ScreenItem | null {
  const { tab, hidden, result } = state
  if (tab === 'cells' && result) {
    const name = state.viewedSheet
    return name && state.selectedSheets.includes(name)
      ? { kind: 'sheet', name }
      : null
  }
  if (tab === 'vba' && result) {
    const shown = visible(result.vba, hidden.vba)
    const c = shown.find((m) => m.name === state.selectedComponent) ?? shown[0]
    return c ? { kind: 'vba', name: c.name } : null
  }
  if (tab === 'powerquery') {
    const name = state.viewedQuery
    return name && !hidden.queries.includes(name)
      ? { kind: 'query', name }
      : null
  }
  return null
}

/** Markdown do botão "Exportar". `null` = nada marcado. */
export function markdownRequest(c: Choice): ExportRequest | null {
  const base = { zip: false, items: {}, sheets: [] as string[] }
  if (c.only) {
    const { kind, name } = c.only
    if (kind === 'sheet')
      return {
        ...base,
        sheets: [name],
        targets: { ...NOTHING, cells_md: true },
        nameKey: 'cells_md',
        ext: 'md',
      }
    if (kind === 'vba')
      return {
        ...base,
        items: { modules: [name] },
        targets: { ...NOTHING, vba_md: true },
        nameKey: 'vba_md',
        ext: 'md',
      }
    return {
      ...base,
      items: { queries: [name], connections: [] },
      targets: { ...NOTHING, power_query: true },
      nameKey: 'power_query',
      ext: 'md',
    }
  }

  const { summary, sheets, hidden, diagnostics } = c
  const hasVba = visible(summary.vba, hidden.vba).length > 0
  const hasPq =
    summary.queries.some((n) => !hidden.queries.includes(n)) ||
    summary.connections.some((n) => !hidden.connections.includes(n))
  if (!sheets.length && !hasVba && !hasPq && !diagnostics) return null
  const items = itemsFilter(summary, hidden)

  if (c.format === 'compiled')
    return {
      sheets,
      items,
      targets: { ...NOTHING, bundle: true, diagnostics },
      splitTokens: c.splitTokens,
      zip: c.splitTokens !== undefined,
      nameKey: 'bundle',
      ext: c.splitTokens === undefined ? 'md' : 'zip',
    }
  return {
    sheets,
    items,
    targets: {
      ...NOTHING,
      cells_md: sheets.length > 0,
      vba_md: hasVba,
      power_query: hasPq,
      diagnostics,
    },
    zip: true,
    nameKey: 'zip',
    ext: 'zip',
  }
}

/** JSON das células marcadas (ou da aba na tela). `null` = não há células. */
export function jsonRequest(c: Choice): ExportRequest | null {
  const sheets = c.only
    ? c.only.kind === 'sheet'
      ? [c.only.name]
      : []
    : c.sheets
  if (!sheets.length) return null
  return {
    sheets,
    items: {},
    targets: { ...NOTHING, json: true },
    zip: false,
    nameKey: 'json',
    ext: 'json',
  }
}

/** Nome sugerido na janela "Salvar como", sem extensão. */
export function suggestedName(
  pattern: string,
  filePath: string,
  today: string,
  extra: string[],
): string {
  const file = filePath.split(/[\\/]/).pop() ?? ''
  const stem = file.replace(/\.[^.]+$/, '')
  const base = pattern
    .replaceAll('{arquivo}', stem)
    .replaceAll('{data}', today)
  return [base, ...extra.map((e) => e.replace(/[<>:"/\\|?*]/g, '_'))].join('_')
}

/** Divide o caminho escolhido em pasta e nome (a extensão é acrescentada pelo Rust). */
export function splitTarget(path: string, ext: string) {
  const cut = Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/')) + 1
  const file = path.slice(cut)
  const matches = file.toLowerCase().endsWith(`.${ext}`)
  return {
    outDir: path.slice(0, cut),
    name: matches ? file.slice(0, -(ext.length + 1)) : file,
    // a janela só confirmou a substituição do caminho exato; se o nome mudar, não sobrescreve
    onExists: matches ? ('overwrite' as const) : ('suffix' as const),
  }
}
