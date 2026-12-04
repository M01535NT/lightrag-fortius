import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SearchIcon, ArrowRightIcon } from 'lucide-react'
import { getPopularLabels, searchLabels } from '@/api/lightrag'
import { useSettingsStore } from '@/stores/settings'
import { useBackendState } from '@/stores/state'
import { getEntitySemanticStyle } from '@/lib/entitySemantics'

export default function SearchView() {
  const { t } = useTranslation()
  const health = useBackendState.use.health()
  const setCurrentTab = useSettingsStore.use.setCurrentTab()
  const setQueryLabel = useSettingsStore.use.setQueryLabel()

  const [query, setQuery] = useState('')
  const [results, setResults] = useState<string[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!health) return
    let cancelled = false
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const items = query.trim()
          ? await searchLabels(query.trim(), 24)
          : await getPopularLabels(12)
        if (!cancelled) setResults(items)
      } catch {
        if (!cancelled) setResults([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    }, 180)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [query, health])

  const openInGraph = (label: string) => {
    setQueryLabel(label)
    setCurrentTab('knowledge-graph')
  }

  return (
    <div className="h-full overflow-auto px-6 py-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="relative">
          <SearchIcon className="text-muted-foreground pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('seshat.search.placeholder')}
            autoFocus
            className="border-primary bg-card text-foreground placeholder:text-muted-foreground focus:ring-ring/20 w-full rounded-2xl border-2 py-3.5 pr-16 pl-12 text-base shadow-sm transition-shadow focus:ring-4 focus:outline-none"
          />
          <kbd className="bg-[var(--surface-well)] text-muted-foreground border-border absolute top-1/2 right-4 -translate-y-1/2 rounded-md border px-2 py-0.5 font-mono text-xs">
            ⌘K
          </kbd>
        </div>

        <div className="border-[var(--status-warn-border)] bg-[var(--status-warn-soft)] text-[var(--status-warn)] rounded-xl border px-4 py-3 text-sm">
          {t('seshat.search.phaseBanner')}
        </div>

        <div className="space-y-2.5">
          <div className="text-muted-foreground font-mono text-xs tracking-wider uppercase">
            {query.trim()
              ? t('seshat.search.matchingEntities', { count: results.length })
              : t('seshat.search.popularEntities')}
          </div>

          {loading ? (
            <div className="text-muted-foreground py-8 text-center text-sm">
              {t('seshat.search.loading')}
            </div>
          ) : results.length === 0 ? (
            <div className="seshat-card rounded-2xl p-8 text-center text-sm text-muted-foreground">
              {t('seshat.search.empty')}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {results.map((label) => {
                const style = getEntitySemanticStyle('concept')
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => openInGraph(label)}
                    className="seshat-card hover:border-[var(--brand-cobalt-border)] group flex cursor-pointer items-center justify-between rounded-xl px-4 py-3.5 text-left transition-all"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: style.dotColor }}
                      />
                      <span className="truncate font-medium text-foreground">{label}</span>
                    </span>
                    <ArrowRightIcon className="text-muted-foreground group-hover:text-primary size-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
