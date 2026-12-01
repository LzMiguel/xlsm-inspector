import { useMemo } from 'react'
import {
  ChevronDown,
  FileSpreadsheet,
  RefreshCw,
  Table2,
} from 'lucide-react'

import { openWorkbook, runExtraction } from '../store/workbookActions'
import { useWorkbookStore } from '../store/workbookStore'
import type { Progress } from '../types/models'
import { visible } from './marks'
import { Alert } from './ui/Alert'
import { Button } from './ui/Button'
import { ScopeSelector } from './ScopeSelector'
import { ProgressBar } from './ui/ProgressBar'
import { cn } from './ui/cn'

function progressLabel(p: Progress | null): string {
  if (!p) return 'Iniciando…'
  if (p.stage === 'vba') return 'Lendo código VBA…'
  if (!p.label) return 'Finalizando…'
  return `Lendo planilha ${p.current + 1} de ${p.total}: ${p.label}`
}

export function ExtractPanel() {
  const status = useWorkbookStore((s) => s.status)
  const progress = useWorkbookStore((s) => s.progress)
  const result = useWorkbookStore((s) => s.result)
  const warnings = useWorkbookStore((s) => s.warnings)
  const selected = useWorkbookStore((s) => s.selectedSheets)
  const modules = useWorkbookStore((s) => s.summary?.vba)
  const hiddenVba = useWorkbookStore((s) => s.hidden.vba)
  const nothing =
    selected.length === 0 && visible(modules ?? [], hiddenVba).length === 0
  const filePath = useWorkbookStore((s) => s.filePath)
  const fromCache = useWorkbookStore((s) => s.fromCache)
  const scope = useWorkbookStore((s) => s.scope)
  const setScope = useWorkbookStore((s) => s.setScope)
  const extracting = status === 'extracting'
  const compact = useWorkbookStore((s) => s.compact)
  const setCompact = useWorkbookStore((s) => s.setCompact)
  const fileName = useWorkbookStore((s) => s.summary?.file_name)

  const cellCount = useMemo(
    () =>
      result?.sheets.reduce((n, s) => n + Object.keys(s.cells).length, 0) ?? 0,
    [result],
  )

  const unread = result
    ? selected.filter((n) => !result.sheets.some((s) => s.name === n))
    : []

  return (
    <section
      className={cn(
        'flex shrink-0 flex-col gap-4 rounded-md border border-border bg-surface px-4',
        'transition-[padding] duration-300 ease-out motion-reduce:transition-none',
        compact ? 'py-2' : 'py-4',
      )}
    >
      <div className="flex flex-wrap items-center gap-4">
        {compact && (
          <>
            <FileSpreadsheet
              size={16}
              strokeWidth={1.75}
              className="shrink-0 text-primary"
              aria-hidden
            />
            <p className="min-w-0 flex-1 truncate text-sm font-medium">
              {fileName}
            </p>
          </>
        )}
        <Button
          size={compact ? 'sm' : 'md'}
          variant={result ? 'secondary' : 'primary'}
          icon={Table2}
          loading={extracting}
          disabled={status === 'loading' || nothing}
          onClick={runExtraction}
        >
          {result ? 'Ler de novo' : 'Ler arquivo'}
        </Button>
        {!compact && (
          <ScopeSelector
            value={scope}
            onChange={setScope}
            disabled={extracting}
          />
        )}
        {!compact && result && !extracting && (
          <p className="text-sm text-muted">
            {cellCount.toLocaleString('pt-BR')} células em{' '}
            {result.sheets.length} {result.sheets.length === 1 ? 'planilha' : 'planilhas'}{' '}
            · {result.vba.length} componente(s) VBA
          </p>
        )}
        {nothing && (
          <p className="text-sm text-warning">
            Marque ao menos uma planilha ou módulo.
          </p>
        )}
        {compact && (
          <Button
            variant="ghost"
            size="sm"
            icon={ChevronDown}
            aria-label="Mostrar os detalhes do arquivo"
            title="Mostrar os detalhes do arquivo"
            onClick={() => setCompact(false)}
          />
        )}
      </div>

      {unread.length > 0 && !extracting && (
        <Alert
          variant="warning"
          title="Marcado, mas ainda não lido"
        >
          {unread.join(', ')}. Clique em “Ler de novo” para incluir.
        </Alert>
      )}

      {fromCache && !extracting && (
        <Alert
          variant="info"
          title="Resultado salvo"
          action={
            <Button
              size="sm"
              variant="secondary"
              icon={RefreshCw}
              onClick={() => filePath && openWorkbook(filePath, true)}
            >
              Recarregar
            </Button>
          }
        >
          O arquivo não foi relido: este é o resultado da última leitura, e o
          arquivo não mudou desde então. Se você o editou e o resultado parece
          antigo, clique em Recarregar.
        </Alert>
      )}

      {extracting && (
        <ProgressBar
          current={progress?.current}
          total={progress?.stage === 'cells' ? progress.total : undefined}
          label={progressLabel(progress)}
        />
      )}

      {/* Muitos avisos rolam aqui dentro e não empurram a pré-visualização. */}
      {!extracting && warnings.length > 0 && (
        <div className="flex max-h-40 flex-col gap-2 overflow-y-auto">
          {warnings.map((w, i) => (
            <Alert
              key={`${w.kind}:${w.sheet}:${i}`}
              variant={w.kind === 'Sampled' ? 'info' : 'warning'}
              title={w.sheet ? `Planilha "${w.sheet}"` : 'Aviso'}
            >
              {w.message}
            </Alert>
          ))}
        </div>
      )}
    </section>
  )
}
