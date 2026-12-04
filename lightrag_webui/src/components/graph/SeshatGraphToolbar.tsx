import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useGraphStore } from '@/stores/graph'
import { useSeshatWorkspaceStore } from '@/stores/seshatWorkspace'
import { resolveEntityCategory } from '@/lib/entitySemantics'
import GraphLabels from '@/components/graph/GraphLabels'
import { cn } from '@/lib/utils'

export default function SeshatGraphToolbar() {
  const { t } = useTranslation()
  const selectedNode = useGraphStore.use.selectedNode()
  const focusedNode = useGraphStore.use.focusedNode()
  const rawGraph = useGraphStore.use.rawGraph()
  const graphNodeCount = useGraphStore.use.graphNodeCount()

  const graphFocusDepth = useSeshatWorkspaceStore.use.graphFocusDepth()
  const setGraphFocusDepth = useSeshatWorkspaceStore.use.setGraphFocusDepth()
  const hiddenCategories = useSeshatWorkspaceStore.use.hiddenCategories()
  const selectedDocumentFilter = useSeshatWorkspaceStore.use.selectedDocumentFilter()
  const resetGraphFilters = useSeshatWorkspaceStore.use.resetGraphFilters()

  const activeNodeId = focusedNode || selectedNode
  const activeLabel = useMemo(() => {
    if (!activeNodeId || !rawGraph) return null
    const node = rawGraph.getNode(activeNodeId)
    return String(node?.properties?.entity_id || node?.labels?.[0] || activeNodeId)
  }, [activeNodeId, rawGraph])

  const visibleCount = useMemo(() => {
    if (!rawGraph) return graphNodeCount
    if (hiddenCategories.length === 0 && selectedDocumentFilter === 'all') {
      return rawGraph.nodes.length
    }
    let count = 0
    for (const n of rawGraph.nodes) {
      const cat = resolveEntityCategory(n.properties?.entity_type)
      if (hiddenCategories.includes(cat)) continue
      if (selectedDocumentFilter !== 'all') {
        const fp = String(n.properties?.file_path || '')
        const parts = fp.split('<SEP>').map((p) => p.trim())
        if (!parts.some((p) => p === selectedDocumentFilter || p.endsWith('/' + selectedDocumentFilter) || p.endsWith('\\' + selectedDocumentFilter))) {
          continue
        }
      }
      count += 1
    }
    return count
  }, [rawGraph, graphNodeCount, hiddenCategories, selectedDocumentFilter])

  const totalCount = rawGraph?.nodes.length ?? graphNodeCount

  const handleResetView = () => {
    useGraphStore.getState().setSelectedNode(null)
    useGraphStore.getState().setFocusedNode(null)
    useGraphStore.getState().setSelectedEdge(null)
    useGraphStore.getState().setFocusedEdge(null)
    resetGraphFilters()
  }

  return (
    <div className="pointer-events-none absolute top-3 right-3 left-3 z-10 flex flex-wrap items-center justify-between gap-2">
      <div className="seshat-card pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl px-3 py-1.5 text-xs">
        <span className="text-muted-foreground">
          {activeLabel ? (
            <>
              {t('seshat.graph.focusedOn')}{' '}
              <strong className="font-semibold text-foreground">{activeLabel}</strong>
            </>
          ) : (
            <strong className="font-semibold text-foreground">
              {t('seshat.graph.exploreTitle')}
            </strong>
          )}
        </span>

        <div className="bg-[var(--surface-well)] inline-flex items-center rounded-lg p-0.5">
          {([1, 2] as const).map((depth) => {
            const active = graphFocusDepth === depth
            return (
              <button
                key={depth}
                type="button"
                onClick={() => setGraphFocusDepth(depth)}
                className={cn(
                  'cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors',
                  active
                    ? 'bg-card text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {depth === 1 ? t('seshat.graph.depth1') : t('seshat.graph.depth2')}
              </button>
            )
          })}
        </div>

        <span className="text-muted-foreground font-mono text-[11px] tabular-nums">
          {t('seshat.graph.visibleEntities', { visible: visibleCount, total: totalCount })}
        </span>
      </div>

      <div className="pointer-events-auto flex items-center gap-2">
        <div className="hidden md:block">
          <GraphLabels />
        </div>
        <button
          type="button"
          onClick={handleResetView}
          className="seshat-card hover:bg-secondary cursor-pointer rounded-xl px-3 py-1.5 text-xs font-medium text-foreground transition-colors"
        >
          {t('seshat.graph.viewWholeGraph')}
        </button>
      </div>
    </div>
  )
}
