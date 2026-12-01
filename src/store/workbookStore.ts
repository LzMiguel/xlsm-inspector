import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { NOTHING_HIDDEN, type Hidden, type HiddenKind } from '../components/marks'
import type {
  AppError,
  ExtractionResult,
  ExtractScope,
  CachedExtraction,
  Diagnostics,
  PathStatus,
  PowerQuery,
  Progress,
  RecentFile,
  VbaComponent,
  Warning,
  WorkbookSummary,
} from '../types/models'

export type Status = 'idle' | 'loading' | 'extracting' | 'ready' | 'error'
export type PreviewTab =
  | 'summary'
  | 'cells'
  | 'vba'
  | 'diagnostics'
  | 'powerquery'
  | 'search'

export interface CellFocus {
  sheet: string
  cell: string
}

export interface ExportPrefs {
  format: 'compiled' | 'separate'
  splitOn: boolean
  splitText: string
  diagnostics: boolean
}

interface WorkbookState {
  filePath: string | null
  summary: WorkbookSummary | null
  selectedSheets: string[]
  /** Módulos, consultas e conexões desmarcados. */
  hidden: Hidden
  result: ExtractionResult | null
  progress: Progress | null
  warnings: Warning[]
  status: Status
  error: AppError | null

  tab: PreviewTab
  selectedComponent: string | null
  /** Aba exibida na guia Células e consulta aberta no Power Query ("só o que está na tela"). */
  viewedSheet: string | null
  viewedQuery: string | null
  diagnostics: Diagnostics | null
  powerQuery: PowerQuery | null
  focus: CellFocus | null
  vbaLine: number | null
  vbaJumpSeq: number
  scope: ExtractScope
  fromCache: boolean
  /** Cards do topo reduzidos a uma faixa (conteúdo rolado). */
  compact: boolean
  wrap: boolean
  /** Seções do Diagnóstico fechadas pelo usuário. */
  closedSections: string[]
  exportPrefs: ExportPrefs
  recent: RecentFile[]
  recentStatus: Record<string, PathStatus>

  setCompact: (compact: boolean) => void
  toggleWrap: () => void
  setSectionOpen: (title: string, open: boolean) => void
  setExportPrefs: (patch: Partial<ExportPrefs>) => void
  setRecent: (list: RecentFile[]) => void
  setRecentStatus: (status: Record<string, PathStatus>) => void
  loadCached: (c: CachedExtraction) => void
  startLoading: (path: string) => void
  setSummary: (summary: WorkbookSummary) => void
  toggleSheet: (name: string) => void
  setAllSheets: (selected: boolean) => void
  toggleHidden: (kind: HiddenKind, name: string) => void
  setHidden: (kind: HiddenKind, names: string[]) => void
  startExtracting: () => void
  setProgress: (p: Progress | null) => void
  setResult: (r: ExtractionResult) => void
  setVba: (vba: VbaComponent[]) => void
  setError: (e: AppError) => void
  setTab: (tab: PreviewTab) => void
  setDiagnostics: (d: Diagnostics) => void
  setPowerQuery: (p: PowerQuery) => void
  goToCell: (focus: CellFocus) => void
  setScope: (scope: ExtractScope) => void
  selectComponent: (name: string) => void
  setViewedSheet: (name: string | null) => void
  setViewedQuery: (name: string | null) => void
  goToVba: (name: string, line: number) => void
  reset: () => void
}

const initial = {
  filePath: null,
  summary: null,
  selectedSheets: [],
  hidden: NOTHING_HIDDEN,
  result: null,
  progress: null,
  warnings: [],
  status: 'idle' as Status,
  error: null,
  selectedComponent: null,
  viewedSheet: null,
  viewedQuery: null,
  diagnostics: null,
  powerQuery: null,
  focus: null,
  vbaLine: null as number | null,
  vbaJumpSeq: 0,
  fromCache: false,
  compact: false,
}

const pickComponent = (vba: VbaComponent[], current: string | null) =>
  vba.some((c) => c.name === current) ? current : (vba[0]?.name ?? null)

export const useWorkbookStore = create<WorkbookState>()(
  persist(
    (set, get) => ({
      ...initial,
      tab: 'summary',
      closedSections: [],
      exportPrefs: {
        format: 'compiled',
        splitOn: false,
        splitText: '30000',
        diagnostics: false,
      },
      recent: [],
      recentStatus: {},
      scope: { kind: 'full' },
      wrap: false,

      setCompact: (compact) => set({ compact }),

      toggleWrap: () => set((s) => ({ wrap: !s.wrap })),

      setSectionOpen: (title, open) =>
        set((s) => {
          const rest = s.closedSections.filter((t) => t !== title)
          return { closedSections: open ? rest : [...rest, title] }
    }),

  setExportPrefs: (patch) =>
    set((s) => ({ exportPrefs: { ...s.exportPrefs, ...patch } })),

  setRecent: (recent) => set({ recent }),

  setRecentStatus: (recentStatus) => set({ recentStatus }),

  loadCached: (c) => {
    const names = get().summary?.sheets.map((s) => s.name) ?? []
    set({
      selectedSheets: names.filter((n) => c.sheets.includes(n)),
      scope: c.scope,
      result: c.result,
      warnings: c.result.warnings,
      powerQuery: c.result.power_query,
      selectedComponent: pickComponent(c.result.vba, null),
      progress: null,
      status: 'ready',
      fromCache: true,
    })
  },

  startLoading: (path) =>
    set({ ...initial, filePath: path, status: 'loading' }),

  setSummary: (summary) =>
    set({
      summary,
      selectedSheets: summary.sheets.map((s) => s.name),
      status: 'ready',
      error: null,
    }),

  toggleSheet: (name) => {
    const cur = get().selectedSheets
    set({
      selectedSheets: cur.includes(name)
        ? cur.filter((n) => n !== name)
        : [...cur, name],
    })
  },

  setAllSheets: (selected) =>
    set({
      selectedSheets: selected
        ? (get().summary?.sheets.map((s) => s.name) ?? [])
        : [],
    }),

  toggleHidden: (kind, name) => {
    const cur = get().hidden[kind]
    get().setHidden(
      kind,
      cur.includes(name) ? cur.filter((n) => n !== name) : [...cur, name],
    )
  },

  setHidden: (kind, names) =>
    set((s) => ({ hidden: { ...s.hidden, [kind]: names } })),

  startExtracting: () =>
    set({
      status: 'extracting',
      compact: false,
      progress: null,
      result: null,
      error: null,
      fromCache: false,
    }),

  setProgress: (progress) => set({ progress }),

  setResult: (result) =>
    set({
      result,
      warnings: result.warnings,
      powerQuery: result.power_query,
      progress: null,
      status: 'ready',
      tab: get().tab === 'summary' ? 'cells' : get().tab,
      selectedComponent: pickComponent(result.vba, get().selectedComponent),
    }),

  setVba: (vba) => {
    const { result, selectedComponent } = get()
    if (!result) return
    set({
      result: { ...result, vba },
      selectedComponent: pickComponent(vba, selectedComponent),
    })
  },

  setError: (error) => set({ error, progress: null, status: 'error' }),

  setTab: (tab) => set({ tab, focus: null }),

  setDiagnostics: (diagnostics) => set({ diagnostics }),

  setPowerQuery: (powerQuery) => set({ powerQuery }),

  goToCell: (focus) => set({ tab: 'cells', focus }),

  setScope: (scope) => set({ scope }),

  selectComponent: (selectedComponent) =>
    set({ selectedComponent, vbaLine: null }),

  setViewedSheet: (viewedSheet) => set({ viewedSheet }),

  setViewedQuery: (viewedQuery) => set({ viewedQuery }),

  goToVba: (selectedComponent, vbaLine) =>
    set((s) => ({
      tab: 'vba',
      selectedComponent,
      vbaLine,
      vbaJumpSeq: s.vbaJumpSeq + 1,
    })),

  reset: () => set({ ...initial }),
    }),
    {
      // Só preferências da interface; nada do conteúdo do arquivo vai para o disco.
      name: 'ui-memory',
      version: 1,
      // sem `migrate` o zustand descarta o que foi salvo antes da versão 1
      migrate: (saved) => saved,
      // campo novo em `exportPrefs` precisa do padrão, e o merge raso o apagaria
      merge: (saved, current) => {
        const s = (saved ?? {}) as Partial<WorkbookState>
        return {
          ...current,
          ...s,
          exportPrefs: { ...current.exportPrefs, ...s.exportPrefs },
        }
      },
      partialize: (s) => ({
        tab: s.tab,
        wrap: s.wrap,
        scope: s.scope,
        closedSections: s.closedSections,
        exportPrefs: s.exportPrefs,
      }),
    },
  ),
)
