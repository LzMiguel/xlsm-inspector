import { WrapText } from 'lucide-react'

import { useWorkbookStore } from '../store/workbookStore'
import { Button } from './ui/Button'

export function WrapToggle({ className }: { className?: string }) {
  const wrap = useWorkbookStore((s) => s.wrap)
  const toggle = useWorkbookStore((s) => s.toggleWrap)
  return (
    <Button
      size="sm"
      icon={WrapText}
      aria-pressed={wrap}
      className={`aria-pressed:border-accent aria-pressed:text-accent ${className ?? ''}`}
      onClick={toggle}
    >
      Quebrar linhas
    </Button>
  )
}
