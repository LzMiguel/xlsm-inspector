import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { useWorkbookStore } from '../store/workbookStore'
import { ExtractPanel } from './ExtractPanel'
import { WrapToggle } from './WrapToggle'

const s = () => useWorkbookStore.getState()

describe('visualização', () => {
  beforeEach(() => {
    s().reset()
    useWorkbookStore.setState({ wrap: false })
  })

  it('o botão alterna a quebra de linha', () => {
    render(<WrapToggle />)
    const button = screen.getByRole('button', { name: 'Quebrar linhas' })
    expect(button).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(button)
    expect(button).toHaveAttribute('aria-pressed', 'true')
    expect(s().wrap).toBe(true)
  })

  it('o painel compacto esconde o escopo e reabre pelo botão', () => {
    s().setCompact(true)
    render(<ExtractPanel />)
    expect(screen.queryByRole('combobox')).toBeNull()
    fireEvent.click(
      screen.getByRole('button', { name: 'Mostrar os detalhes do arquivo' }),
    )
    expect(s().compact).toBe(false)
    expect(screen.getByRole('combobox')).toBeInTheDocument()
  })
})
