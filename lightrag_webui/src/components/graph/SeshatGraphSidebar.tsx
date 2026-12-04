import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import Checkbox from '@/components/ui/Checkbox'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select'
import { useGraphStore } from '@/stores/graph'
import { useSettingsStore } from '@/stores/settings'
import { useSeshatWorkspaceStore } from '@/stores/seshatWorkspace'
import { resolveEntityCategory, SESHAT_ENTITY_LEGEND } from '@/lib/entitySemantics'
import { findPotentialDuplicateNodes } from '@/lib/duplicateEntities'
import { cn } from '@/lib/utils'

function basename(path: string): string {
  const parts = path.split(/[\\/]/)
  return parts[parts.length - 1] || path
}

export default function SeshatGraphSidebar() {
  const { t } = useTranslation()
  const rawGraph = useGraphStore.use.rawGraph()
  const showEdgeLabel = useSettingsStore.use.showEdgeLabel()
  const setCurrentTab = useSettingsStore.use.setCurrentTab()

  const hiddenCategories = useSeshatWorkspaceStore.use.hiddenCategories()
  const toggleCategory = useSeshatWorkspaceStore.use.toggleCategory()
  const tags = useSeshatWorkspaceStore.use.tags()
  const graphInsights = useSeshatWorkspaceStore.use.graphInsights()
  const selectedTagFilter = useSeshatWorkspaceStore.use.selectedTagFilter()
  const setSelectedTagFilter = useSeshatWorkspaceStore.use.setSelectedTagFilter()
  const selectedDocumentFilter = useSeshatWorkspaceStore.use.selectedDocumentFilter()
  const setSelectedDocumentFilter = useSeshatWorkspaceStore.use.setSelectedDocumentFilter()
  const highlightDuplicates = useSeshatWorkspaceStore.use.highlightDuplicates()
  const setHighlightDuplicates = useSeshatWorkspaceStore.use.setHighlightDuplicates()

  const { categoryCounts, docOptions, duplicatePairCount } = useMemo(() => {
    const counts = { person: 0, concept: 0, clause: 0, norm: 0 }
    const docs = new Set<string>()
    const nodes = rawGraph?.nodes ?? []
    for (const node of nodes) {
      const cat = resolveEntityCategory(node.properties?.entity_type)
      counts[cat] += 1
      const fp = String(node.properties?.file_path || '')
      if (fp) {
        for (const part of fp.split('<SEP>')) {
          const clean = part.trim()
          if (clean && clean !== 'unknown_source') {
            docs.add(clean)
          }
        }
      }
    }
    const localDups = nodes.length > 0 ? findPotentialDuplicateNodes(nodes).pairs.length : 0
    const dups = Array.isArray(graphInsights?.duplicate_candidates)
      ? graphInsights.duplicate_candidates.length
      : localDups
    return {
      categoryCounts: counts,
      docOptions: Array.from(docs).sort(),
      duplicatePairCount: dups
    }
  }, [rawGraph, graphInsights])

  return (
    <aside className="border-border bg-card flex h-full flex-col justify-between overflow-y-auto border-r p-4">
      <div className="space-y-5">
        {/* Entity types */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-muted-foreground font-mono text-[11px] font-medium tracking-wider uppercase">
              {t('seshat.graph.entityTypesTitle')}
            </h2>
            <button
              type="button"
              onClick={() => setCurrentTab('settings')}
              className="text-primary hover:underline cursor-pointer text-xs font-medium"
            >
              {t('seshat.graph.editLink')}
            </button>
          </div>
          <div className="space-y-2">
            {SESHAT_ENTITY_LEGEND.map((item) => {
              const checked = !hiddenCategories.includes(item.category)
              return (
                <label
                  key={item.category}
                  className="flex cursor-pointer items-center justify-between gap-2 text-xs select-none"
                >
                  <span className="flex items-center gap-2">
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => toggleCategory(item.category)}
                    />
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: item.dotColor }}
                    />
                    <span className="font-medium text-foreground">{t(item.labelKey)}</span>
                  </span>
                  <span className="text-muted-foreground font-mono text-[11px] tabular-nums">
                    {categoryCounts[item.category]}
                  </span>
                </label>
              )
            })}
          </div>
        </section>

        {/* Tags */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-muted-foreground font-mono text-[11px] font-medium tracking-wider uppercase">
              {t('seshat.graph.tagsTitle')}
            </h2>
            <button
              type="button"
              onClick={() => setCurrentTab('settings')}
              className="text-primary hover:underline cursor-pointer text-xs font-medium"
            >
              {t('seshat.graph.manageLink')}
            </button>
          </div>
          {tags.length === 0 ? (
            <p className="text-muted-foreground text-xs">
              {t('seshat.graph.noTagsHint')}
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag) => {
                const active = selectedTagFilter === tag.id
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => setSelectedTagFilter(tag.id)}
                    className={cn(
                      'cursor-pointer rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
                      active
                        ? 'border-primary bg-accent text-accent-foreground'
                        : 'border-border bg-card text-foreground hover:bg-secondary/70'
                    )}
                  >
                    {tag.name}
                  </button>
                )
              })}
            </div>
          )}
        </section>

        {/* Documents filter */}
        <section className="space-y-2">
          <h2 className="text-muted-foreground font-mono text-[11px] font-medium tracking-wider uppercase">
            {t('seshat.graph.documentsTitle')}
          </h2>
          <Select value={selectedDocumentFilter} onValueChange={setSelectedDocumentFilter}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                {t('seshat.graph.allDocuments', { count: docOptions.length })}
              </SelectItem>
              {docOptions.map((doc) => (
                <SelectItem key={doc} value={doc}>
                  {basename(doc)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </section>

        {/* Display toggles */}
        <section className="space-y-2.5">
          <h2 className="text-muted-foreground font-mono text-[11px] font-medium tracking-wider uppercase">
            {t('seshat.graph.showTitle')}
          </h2>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground select-none">
            <Checkbox
              checked={showEdgeLabel}
              onCheckedChange={(checked) =>
                useSettingsStore.setState({ showEdgeLabel: checked === true })
              }
            />
            <span>{t('seshat.graph.showRelationNames')}</span>
          </label>
          <label className="flex cursor-pointer items-center justify-between gap-2 text-xs text-foreground select-none">
            <span className="flex items-center gap-2">
              <Checkbox
                checked={highlightDuplicates}
                onCheckedChange={(checked) => setHighlightDuplicates(checked === true)}
              />
              <span>{t('seshat.graph.showPotentialDuplicates')}</span>
            </span>
            {duplicatePairCount > 0 && (
              <span className="bg-[var(--status-warn-soft)] text-[var(--status-warn)] rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums">
                {duplicatePairCount}
              </span>
            )}
          </label>
        </section>
      </div>

      {/* Bottom tip */}
      <div className="border-[var(--brand-cobalt-border)]/60 bg-accent/65 text-accent-foreground mt-5 rounded-xl border p-3 text-xs leading-relaxed">
        {t('seshat.graph.sidebarTip')}
      </div>
    </aside>
  )
}
