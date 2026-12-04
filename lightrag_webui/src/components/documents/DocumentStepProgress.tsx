import { useTranslation } from 'react-i18next'
import type { DocStatus } from '@/api/lightrag'
import { cn } from '@/lib/utils'

interface DocumentStepProgressProps {
  status: DocStatus
}

function resolveSegments(status: DocStatus): {
  segments: ('ok' | 'active' | 'err' | 'idle')[]
  pillLabelKey: string
  pillVariant: 'ok' | 'active' | 'err' | 'idle'
} {
  switch (status) {
    case 'processed':
      return {
        segments: ['ok', 'ok', 'ok', 'ok'],
        pillLabelKey: 'seshat.docs.stepStatus.ready',
        pillVariant: 'ok'
      }
    case 'processing':
    case 'preprocessed':
      return {
        segments: ['ok', 'ok', 'active', 'idle'],
        pillLabelKey: 'seshat.docs.stepStatus.step3',
        pillVariant: 'active'
      }
    case 'analyzing':
      return {
        segments: ['ok', 'active', 'idle', 'idle'],
        pillLabelKey: 'seshat.docs.stepStatus.step2',
        pillVariant: 'active'
      }
    case 'parsing':
      return {
        segments: ['active', 'idle', 'idle', 'idle'],
        pillLabelKey: 'seshat.docs.stepStatus.step1',
        pillVariant: 'active'
      }
    case 'failed':
      return {
        segments: ['err', 'idle', 'idle', 'idle'],
        pillLabelKey: 'seshat.docs.stepStatus.error',
        pillVariant: 'err'
      }
    case 'deleting':
      return {
        segments: ['err', 'err', 'idle', 'idle'],
        pillLabelKey: 'documentPanel.documentManager.status.deleting',
        pillVariant: 'err'
      }
    case 'pending':
    default:
      return {
        segments: ['idle', 'idle', 'idle', 'idle'],
        pillLabelKey: 'seshat.docs.stepStatus.pending',
        pillVariant: 'idle'
      }
  }
}

export function DocumentStepBars({ status }: DocumentStepProgressProps) {
  const { segments } = resolveSegments(status)
  return (
    <div className="flex w-28 items-center gap-1" aria-hidden="true">
      {segments.map((seg, i) => (
        <span
          key={i}
          className={cn(
            'h-1.5 flex-1 rounded-full transition-colors',
            seg === 'ok' && 'bg-[var(--status-ok)]',
            seg === 'active' && 'bg-[var(--brand-cobalt)] animate-pulse',
            seg === 'err' && 'bg-[var(--status-err)]',
            seg === 'idle' && 'bg-border'
          )}
        />
      ))}
    </div>
  )
}

export function DocumentStatusPill({ status }: DocumentStepProgressProps) {
  const { t } = useTranslation()
  const { pillLabelKey, pillVariant } = resolveSegments(status)

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-medium',
        pillVariant === 'ok' && 'bg-[var(--status-ok-soft)] text-[var(--status-ok)]',
        pillVariant === 'active' && 'bg-accent text-accent-foreground',
        pillVariant === 'err' && 'bg-[var(--status-err-soft)] text-[var(--status-err)]',
        pillVariant === 'idle' && 'bg-[var(--surface-well)] text-muted-foreground'
      )}
    >
      {t(pillLabelKey)}
    </span>
  )
}
