import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getPopularLabels } from '@/api/lightrag'
import { useBackendState } from '@/stores/state'
import { useSettingsStore } from '@/stores/settings'
import { getEntitySemanticStyle } from '@/lib/entitySemantics'

interface DocumentsSideRailProps {
  failedCount: number
  onRetryFailed: () => void
  onOpenGraph: () => void
  onOpenPipeline: () => void
}

export default function DocumentsSideRail({
  failedCount,
  onRetryFailed,
  onOpenGraph,
  onOpenPipeline
}: DocumentsSideRailProps) {
  const { t } = useTranslation()
  const health = useBackendState.use.health()
  const pipelineActive = useBackendState.use.pipelineActive()
  const currentTab = useSettingsStore.use.currentTab()
  const [labels, setLabels] = useState<string[]>([])

  useEffect(() => {
    if (!health || currentTab !== 'documents') return
    let cancelled = false
    getPopularLabels(6)
      .then((res) => {
        if (!cancelled) setLabels(res)
      })
      .catch(() => {
        if (!cancelled) setLabels([])
      })
    return () => {
      cancelled = true
    }
  }, [health, currentTab])

  return (
    <aside className="flex flex-col gap-4">
      <section className="seshat-card rounded-2xl p-4 space-y-3">
        <h2 className="text-sm font-semibold text-foreground">
          {t('seshat.docs.learnedTitle')}
        </h2>

        {labels.length === 0 ? (
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t('seshat.docs.learnedEmpty')}
          </p>
        ) : (
          <ul className="space-y-2">
            {labels.map((label, idx) => {
              const style = getEntitySemanticStyle(
                idx % 4 === 0 ? 'concept' : idx % 4 === 1 ? 'clause' : idx % 4 === 2 ? 'person' : 'norm'
              )
              return (
                <li key={label} className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: style.dotColor }}
                    />
                    <span className="truncate font-medium text-foreground">{label}</span>
                  </span>
                  <span className="text-muted-foreground shrink-0 font-mono text-[11px]">
                    {t('seshat.docs.inGraph')}
                  </span>
                </li>
              )
            })}
          </ul>
        )}

        <button
          type="button"
          onClick={onOpenGraph}
          className="text-primary hover:underline cursor-pointer text-xs font-medium"
        >
          {t('seshat.docs.viewChangesInGraph')}
        </button>
      </section>

      <section className="border-[var(--status-warn-border)] bg-[var(--status-warn-soft)] rounded-2xl border p-4 space-y-2.5">
        <h3 className="text-[var(--status-warn)] text-sm font-semibold">
          {failedCount > 0
            ? t('seshat.docs.failedBannerTitle', { count: failedCount })
            : pipelineActive
              ? t('seshat.docs.pipelineActiveTitle')
              : t('seshat.docs.pipelineIdleTitle')}
        </h3>
        <p className="text-[var(--status-warn)]/90 text-xs leading-relaxed">
          {failedCount > 0
            ? t('seshat.docs.failedBannerBody')
            : pipelineActive
              ? t('seshat.docs.pipelineActiveBody')
              : t('seshat.docs.pipelineIdleBody')}
        </p>
        <div className="pt-0.5">
          {failedCount > 0 ? (
            <button
              type="button"
              onClick={onRetryFailed}
              className="border-[var(--status-warn-border)] bg-card hover:bg-secondary cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium text-foreground transition-colors"
            >
              {t('seshat.docs.retryFailedAction')}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenPipeline}
              className="border-[var(--status-warn-border)] bg-card hover:bg-secondary cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium text-foreground transition-colors"
            >
              {t('documentPanel.documentManager.pipelineStatusButton')}
            </button>
          )}
        </div>
      </section>
    </aside>
  )
}
