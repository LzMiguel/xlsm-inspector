import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'

import {
  estimateBundle,
  exportOutputs,
  getBuiltinTemplates,
  pickSavePath,
  revealInFolder,
  toAppError,
} from '../api/commands'
import { useHotkey } from '../hooks/useHotkey'
import { useSettingsStore } from '../store/settingsStore'
import { useWorkbookStore } from '../store/workbookStore'
import type {
  AppError,
  BundleEstimate,
  ExtractScope,
  FileNames,
  TemplatePreset,
} from '../types/models'
import { ErrorAlert } from './ErrorAlert'
import {
  jsonRequest,
  markdownRequest,
  screenItem,
  splitTarget,
  suggestedName,
  type Choice,
  type ExportRequest,
  type ScreenItem,
} from './exportPlan'
import type { Hidden } from './marks'
import { ScopeSelector } from './ScopeSelector'
import { Button } from './ui/Button'
import { Checkbox } from './ui/Checkbox'
import { Dialog } from './ui/Dialog'
import { Field, Input, Select } from './ui/Fields'
import { Toast } from './ui/Toast'

const SCREEN_LABEL: Record<ScreenItem['kind'], string> = {
  sheet: 'a planilha',
  vba: 'o módulo',
  query: 'a consulta',
}

/** Cópia das marcas da sidebar; mudanças aqui não voltam para ela. */
interface Draft {
  sheets: string[]
  hidden: Hidden
  diagnostics: boolean
  screen: ScreenItem | null
  onlyScreen: boolean
}

function Group({
  title,
  names,
  off,
  disabled,
  onChange,
}: {
  title: string
  names: string[]
  off: string[]
  disabled: boolean
  onChange: (off: string[]) => void
}) {
  if (names.length === 0) return null
  const marked = names.filter((n) => !off.includes(n)).length
  return (
    <fieldset className="flex min-w-0 flex-col gap-1">
      <Checkbox
        label={
          <span className="font-semibold">
            {title}{' '}
            <span className="font-normal text-muted">
              ({marked}/{names.length})
            </span>
          </span>
        }
        checked={marked === names.length}
        indeterminate={marked > 0 && marked < names.length}
        disabled={disabled}
        onChange={(all) => onChange(all ? [] : names)}
      />
      <ul className="flex max-h-32 flex-col gap-1 overflow-y-auto pl-6">
        {names.map((name, i) => (
          <li key={`${name}-${i}`}>
            <Checkbox
              className="max-w-full"
              label={
                <span
                  className="min-w-0 truncate"
                  title={name}
                >
                  {name}
                </span>
              }
              checked={!off.includes(name)}
              disabled={disabled}
              onChange={(on) =>
                onChange(
                  on ? off.filter((n) => n !== name) : [...off, name],
                )
              }
            />
          </li>
        ))}
      </ul>
    </fieldset>
  )
}

export function ExportPanel() {
  const filePath = useWorkbookStore((s) => s.filePath)
  const summary = useWorkbookStore((s) => s.summary)
  const result = useWorkbookStore((s) => s.result)
  const extractScope = useWorkbookStore((s) => s.scope)
  const busyElsewhere = useWorkbookStore(
    (s) => s.status === 'loading' || s.status === 'extracting',
  )
  const settings = useSettingsStore((s) => s.settings)
  const { vba_options: vbaOptions, presets, file_names } = settings

  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const { format, splitOn, splitText } = useWorkbookStore((s) => s.exportPrefs)
  const setPrefs = useWorkbookStore((s) => s.setExportPrefs)
  const [exportScope, setExportScope] = useState<ExtractScope | null>(null)
  const [templateName, setTemplateName] = useState('')
  const [builtin, setBuiltin] = useState<TemplatePreset[]>([])
  const [estimate, setEstimate] = useState<{
    key: string
    value: BundleEstimate | null // null = o cálculo falhou
  } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AppError | null>(null)
  const [done, setDone] = useState<string[] | null>(null)

  const scope = exportScope ?? extractScope
  const template =
    [...builtin, ...presets].find((p) => p.name === templateName)?.template ??
    settings.template
  const splitValue = Number.parseInt(splitText, 10)
  const splitTokens = splitOn && splitValue >= 1 ? splitValue : undefined

  const choice: Choice | null =
    summary && draft
      ? {
          summary,
          sheets: draft.sheets,
          hidden: draft.hidden,
          diagnostics: draft.diagnostics,
          format,
          splitTokens,
          only: draft.onlyScreen ? draft.screen : null,
        }
      : null
  const markdown = choice && markdownRequest(choice)
  const json = choice && jsonRequest(choice)
  const canRun = !busy && !busyElsewhere

  const estimateKey =
    open && filePath && markdown?.targets.bundle
      ? JSON.stringify({
          path: filePath,
          sheets: markdown.sheets,
          items: markdown.items,
          diagnostics: markdown.targets.diagnostics,
          splitTokens: markdown.splitTokens,
          scope,
          vbaOptions,
          template,
        })
      : null
  const estimateReady = estimate !== null && estimate.key === estimateKey
  const currentEstimate = estimateReady ? estimate.value : null

  useEffect(() => {
    setOpen(false)
    setDone(null)
  }, [filePath])

  useEffect(() => {
    if (!open || builtin.length > 0) return
    let cancelled = false
    getBuiltinTemplates()
      .then((list) => {
        if (!cancelled) setBuiltin(list)
      })
      .catch((e) => {
        if (!cancelled) setError(toAppError(e))
      })
    return () => {
      cancelled = true
    }
  }, [open, builtin.length])

  useEffect(() => {
    if (!estimateKey) return
    let cancelled = false
    const timer = setTimeout(() => {
      estimateBundle(JSON.parse(estimateKey))
        .then((value) => {
          if (!cancelled) setEstimate({ key: estimateKey, value })
        })
        .catch(() => {
          if (!cancelled) setEstimate({ key: estimateKey, value: null })
        })
    }, 300)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [estimateKey])

  async function run(request: ExportRequest) {
    if (!filePath || !canRun) return
    setError(null)
    const suffix =
      scope.kind !== 'full' && request.sheets.length > 0 ? '_amostra' : ''
    const names: FileNames = {
      ...file_names,
      json: file_names.json + suffix,
      cells_md: file_names.cells_md + suffix,
      bundle: file_names.bundle + suffix,
    }
    const only = draft?.onlyScreen ? draft.screen : null
    // o compilado dividido é um .zip, mas o nome sugerido segue o do arquivo compilado
    const suggestion = suggestedName(
      names[request.targets.bundle ? 'bundle' : request.nameKey],
      filePath,
      new Date().toLocaleDateString('sv-SE'),
      only ? [only.name] : [],
    )
    try {
      const path = await pickSavePath(
        `${suggestion}.${request.ext}`,
        request.ext,
        settings.default_out_dir ?? undefined,
      )
      if (!path) return
      setBusy(true)
      const target = splitTarget(path, request.ext)
      names[request.zip ? 'zip' : request.nameKey] = target.name
      const files = await exportOutputs({
        path: filePath,
        outDir: target.outDir,
        targets: request.targets,
        sheets: request.sheets,
        items: request.items,
        zip: request.zip,
        splitTokens: request.splitTokens,
        vbaOptions,
        names,
        template,
        onExists: target.onExists,
        scope,
      })
      setDone(files)
      setOpen(false)
    } catch (e) {
      setError(toAppError(e))
    } finally {
      setBusy(false)
    }
  }

  const canOpen = !!filePath && !!summary && !busyElsewhere
  const openDialog = () => {
    if (!canOpen) return
    const state = useWorkbookStore.getState()
    setDraft({
      sheets: state.selectedSheets,
      hidden: state.hidden,
      diagnostics: state.exportPrefs.diagnostics,
      screen: screenItem(state),
      onlyScreen: false,
    })
    setError(null)
    setExportScope(null)
    setTemplateName('')
    setOpen(true)
  }

  useHotkey('e', openDialog)

  const patch = (p: Partial<Draft>) => setDraft((d) => d && { ...d, ...p })
  const patchHidden = (p: Partial<Hidden>) =>
    setDraft((d) => d && { ...d, hidden: { ...d.hidden, ...p } })

  let options = null
  if (summary && draft) {
    const sheetNames = summary.sheets.map((s) => s.name)
    const locked = busy || draft.onlyScreen
    options = (
      <>
        {draft.screen && (
          <Checkbox
            label={`Exportar só o que está na tela: ${SCREEN_LABEL[draft.screen.kind]} "${draft.screen.name}"`}
            checked={draft.onlyScreen}
            disabled={busy}
            onChange={(onlyScreen) => patch({ onlyScreen })}
          />
        )}

        <div className="grid grid-cols-2 gap-4">
          <Group
            title="Planilhas"
            names={sheetNames}
            off={sheetNames.filter((n) => !draft.sheets.includes(n))}
            disabled={locked}
            onChange={(off) =>
              patch({ sheets: sheetNames.filter((n) => !off.includes(n)) })
            }
          />
          <Group
            title="VBA"
            names={summary.vba.map((m) => m.name)}
            off={draft.hidden.vba}
            disabled={locked}
            onChange={(vba) => patchHidden({ vba })}
          />
          <Group
            title="Consultas Power Query"
            names={summary.queries}
            off={draft.hidden.queries}
            disabled={locked}
            onChange={(queries) => patchHidden({ queries })}
          />
          <Group
            title="Conexões"
            names={summary.connections}
            off={draft.hidden.connections}
            disabled={locked}
            onChange={(connections) => patchHidden({ connections })}
          />
        </div>

        <Checkbox
          label="Incluir diagnóstico (do arquivo inteiro)"
          checked={draft.diagnostics}
          disabled={locked}
          onChange={(diagnostics) => {
            patch({ diagnostics })
            setPrefs({ diagnostics })
          }}
        />

        <fieldset
          className="flex flex-col gap-2"
          disabled={locked}
        >
          <legend className="mb-1 text-sm font-semibold">Formato</legend>
          {(
            [
              ['compiled', 'Compilado: um Markdown único para IA'],
              ['separate', 'Separado: um .zip com um arquivo por tipo'],
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className="inline-flex cursor-pointer items-center gap-2 text-sm"
            >
              <input
                type="radio"
                name="export-format"
                className="size-4 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                checked={format === value}
                onChange={() => setPrefs({ format: value })}
              />
              {label}
            </label>
          ))}
        </fieldset>

        {format === 'compiled' && !draft.onlyScreen && (
          <div className="flex flex-col gap-2">
            <Checkbox
              label="Dividir em partes (grava um .zip)"
              checked={splitOn}
              disabled={busy}
              onChange={(on) => setPrefs({ splitOn: on })}
            />
            {splitOn && (
              <Field label="Tokens por parte (aproximado)">
                <Input
                  type="number"
                  min={1}
                  step={1000}
                  className="py-1 font-mono text-xs"
                  disabled={busy}
                  value={splitText}
                  onChange={(e) =>
                    setPrefs({ splitText: e.currentTarget.value })
                  }
                />
              </Field>
            )}
            {splitOn && !splitTokens && (
              <p className="text-xs text-warning">
                Informe um número maior que 0 para dividir em partes.
              </p>
            )}
            <p
              className="text-xs text-muted"
              aria-live="polite"
            >
              {!estimateKey
                ? 'Estimativa de tokens: ≈ caracteres ÷ 4.'
                : currentEstimate
                  ? `≈ ${currentEstimate.tokens.toLocaleString('pt-BR')} tokens (estimativa)` +
                    (currentEstimate.parts > 1
                      ? ` · ${currentEstimate.parts} partes`
                      : '')
                  : estimateReady
                    ? 'Não foi possível calcular a estimativa.'
                    : 'Calculando estimativa…'}
            </p>
          </div>
        )}

        <ScopeSelector
          value={scope}
          onChange={setExportScope}
          disabled={busy}
        />

        <Field label="Modelo da exportação">
          <Select
            value={templateName}
            disabled={busy}
            onChange={(e) => setTemplateName(e.currentTarget.value)}
          >
            <option value="">Modelo padrão</option>
            {builtin.map((p) => (
              <option key={p.name}>{p.name}</option>
            ))}
            {presets.length > 0 && (
              <optgroup label="Meus modelos">
                {presets.map((p) => (
                  <option key={p.name}>{p.name}</option>
                ))}
              </optgroup>
            )}
          </Select>
        </Field>

        {!markdown && (
          <p className="text-sm text-warning">Marque ao menos um item.</p>
        )}

        {error && <ErrorAlert error={error} />}

        <div className="flex items-center justify-end gap-2">
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => setOpen(false)}
          >
            Cancelar
          </Button>
          <Button
            size="sm"
            disabled={!canRun || !json}
            title="JSON das células marcadas"
            onClick={() => json && run(json)}
          >
            Exportar JSON
          </Button>
          <Button
            variant="primary"
            icon={Download}
            loading={busy}
            disabled={!canRun || !markdown}
            onClick={() => markdown && run(markdown)}
          >
            Exportar
          </Button>
        </div>
      </>
    )
  }

  return (
    <section
      aria-label="Exportação"
      className="flex flex-col gap-3 border-t border-border p-4"
    >
      <Button
        className="w-full"
        variant={result ? 'primary' : 'secondary'}
        icon={Download}
        disabled={!canOpen}
        title="Ctrl+E"
        onClick={openDialog}
      >
        Exportar…
      </Button>
      {!result && canOpen && (
        <p className="text-xs text-muted">
          Sem leitura prévia, o arquivo será lido ao exportar.
        </p>
      )}

      <Dialog
        open={open}
        wide
        preventClose={busy}
        onClose={() => {
          if (!busy) setOpen(false)
        }}
        title="Exportar"
      >
        {options}
      </Dialog>

      {done && (
        <Toast
          message={`Concluído: ${done.length} arquivo(s) gerado(s).`}
          actionLabel="Abrir pasta"
          onAction={() => {
            if (done[0])
              revealInFolder(done[0]).catch((e) =>
                useWorkbookStore.getState().setError(toAppError(e)),
              )
          }}
          onClose={() => setDone(null)}
        />
      )}
    </section>
  )
}
