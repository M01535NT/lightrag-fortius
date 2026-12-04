import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ArrowRightIcon } from 'lucide-react'
import { useGraphStore } from '@/stores/graph'
import { useSettingsStore } from '@/stores/settings'
import { useBackendState } from '@/stores/state'
import { useSeshatWorkspaceStore } from '@/stores/seshatWorkspace'
import useLightragGraph from '@/hooks/useLightragGraph'
import { getEntitySemanticStyle } from '@/lib/entitySemantics'
import { mergeEntities, updateEntity } from '@/api/lightrag'
import PropertyEditDialog from '@/components/graph/PropertyEditDialog'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/Dialog'
import Button from '@/components/ui/Button'
import { errorMessage } from '@/lib/utils'

export default function SeshatGraphInspector() {
  const { t } = useTranslation()
  const { getNode } = useLightragGraph()
  const selectedNode = useGraphStore.use.selectedNode()
  const focusedNode = useGraphStore.use.focusedNode()
  const rawGraph = useGraphStore.use.rawGraph()
  const graphDataVersion = useGraphStore.use.graphDataVersion()
  const pipelineBusy = useBackendState.use.pipelineBusy()
  const setCurrentTab = useSettingsStore.use.setCurrentTab()
  const setPendingAskPrompt = useSeshatWorkspaceStore.use.setPendingAskPrompt()
  const graphInsights = useSeshatWorkspaceStore.use.graphInsights()
  const fetchGraphInsights = useSeshatWorkspaceStore.use.fetchGraphInsights()

  const [editOpen, setEditOpen] = useState(false)
  const [editValue, setEditValue] = useState('')
  const [allowMerge, setAllowMerge] = useState(false)
  const [isSavingEdit, setIsSavingEdit] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)

  const [mergeOpen, setMergeOpen] = useState(false)
  const [mergeSource, setMergeSource] = useState('')
  const [mergeTarget, setMergeTarget] = useState('')
  const [isMerging, setIsMerging] = useState(false)

  const activeNodeId = focusedNode || selectedNode

  const inspected = useMemo(() => {
    // Depend on graphDataVersion so inspector refreshes after edits/merges
    void graphDataVersion
    if (!activeNodeId) return null
    const node = getNode(activeNodeId)
    if (!node) return null

    const entityName = String(node.properties?.entity_id || node.labels?.[0] || node.id)
    const entityType = String(node.properties?.entity_type || '')
    const description = String(node.properties?.description || '')
    const sourceIds = String(node.properties?.source_id || '')
      .split('<SEP>')
      .map((s) => s.trim())
      .filter(Boolean)
    const docPaths = new Set(
      String(node.properties?.file_path || '')
        .split('<SEP>')
        .map((s) => s.trim())
        .filter((s) => s && s !== 'unknown_source')
    )

    const relations: { neighborId: string; neighborLabel: string; relationText: string }[] = []
    const state = useGraphStore.getState()
    if (state.sigmaGraph && state.rawGraph && state.sigmaGraph.hasNode(node.id)) {
      const edgeIds = state.sigmaGraph.edges(node.id)
      for (const edgeId of edgeIds) {
        const edge = state.rawGraph.getEdge(edgeId, true)
        if (!edge) continue
        const neighborId = edge.source === node.id ? edge.target : edge.source
        const neighbor = state.rawGraph.getNode(neighborId)
        if (!neighbor) continue
        const neighborLabel = String(
          neighbor.properties?.entity_id || neighbor.labels?.[0] || neighborId
        )
        const kw = String(edge.properties?.keywords || edge.type || '')
          .split(',')[0]
          .trim()
        relations.push({
          neighborId,
          neighborLabel,
          relationText: kw || t('seshat.graph.connectedRelation')
        })
      }
    }

    return {
      node,
      entityName,
      entityType,
      description,
      relationCount: relations.length,
      chunkCount: sourceIds.length,
      docCount: docPaths.size,
      relations: relations.slice(0, 8)
    }
  }, [activeNodeId, getNode, graphDataVersion, t])

  const topEntities = useMemo(() => {
    if (!rawGraph) return []
    return [...rawGraph.nodes]
      .sort((a, b) => (b.degree || 0) - (a.degree || 0))
      .slice(0, 6)
      .map((n) => ({
        id: n.id,
        label: String(n.properties?.entity_id || n.labels?.[0] || n.id),
        type: String(n.properties?.entity_type || '')
      }))
  }, [rawGraph])

  const handleOpenEdit = () => {
    if (!inspected) return
    setEditValue(inspected.description)
    setEditError(null)
    setEditOpen(true)
  }

  const handleSaveEdit = async () => {
    if (!inspected) return
    setIsSavingEdit(true)
    setEditError(null)
    try {
      await updateEntity(
        inspected.entityName,
        { description: editValue },
        false,
        allowMerge
      )
      useGraphStore.getState().updateNodeAndSelect(
        inspected.node.id,
        inspected.entityName,
        'description',
        editValue
      )
      toast.success(t('graphPanel.propertiesView.success.entityUpdated'))
      setEditOpen(false)
    } catch (err) {
      setEditError(errorMessage(err))
    } finally {
      setIsSavingEdit(false)
    }
  }

  const handleConfirmMerge = async () => {
    const sourceName = mergeSource.trim() || inspected?.entityName || ''
    if (!sourceName || !mergeTarget.trim()) return
    setIsMerging(true)
    try {
      await mergeEntities([sourceName], mergeTarget.trim())
      toast.success(t('graphPanel.propertiesView.success.entityMerged'))
      setMergeOpen(false)
      setMergeSource('')
      setMergeTarget('')
      useGraphStore.getState().setSelectedNode(null)
      useGraphStore.getState().setFocusedNode(null)
      useGraphStore.getState().incrementGraphDataVersion()
      void fetchGraphInsights()
    } catch (err) {
      toast.error(t('graphPanel.propertiesView.errors.mergeFailed', { error: errorMessage(err) }))
    } finally {
      setIsMerging(false)
    }
  }

  const mergeDialog = (
    <Dialog open={mergeOpen} onOpenChange={setMergeOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('seshat.graph.mergeDialogTitle')}</DialogTitle>
          <DialogDescription>
            {t('seshat.graph.mergeDialogDescription', {
              entity: mergeSource || inspected?.entityName || ''
            })}
          </DialogDescription>
        </DialogHeader>
        <div className="py-2">
          <input
            type="text"
            value={mergeTarget}
            onChange={(e) => setMergeTarget(e.target.value)}
            placeholder={t('seshat.graph.mergeTargetPlaceholder')}
            className="border-input bg-card text-foreground focus:ring-ring w-full rounded-xl border px-3 py-2 text-sm focus:ring-2 focus:outline-none"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setMergeOpen(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={() => void handleConfirmMerge()}
            disabled={!mergeTarget.trim() || isMerging}
          >
            {isMerging ? t('common.saving') : t('seshat.graph.mergeButton')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )

  if (!inspected) {
    return (
      <aside className="border-border bg-card flex h-full flex-col justify-between overflow-y-auto border-l p-5">
        <div className="space-y-4">
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-foreground">
              {t('seshat.graph.inspectorEmptyTitle')}
            </h2>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {t('seshat.graph.inspectorEmptyBody')}
            </p>
          </div>

          {graphInsights && (
            <div className="space-y-2 pt-1">
              <div className="text-muted-foreground font-mono text-[10px] font-medium tracking-wider uppercase">
                {t('seshat.graph.insightsTitle')}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-[var(--surface-well)] rounded-xl px-3 py-2">
                  <div className="text-sm font-semibold text-foreground tabular-nums">
                    {graphInsights.total_nodes}
                  </div>
                  <div className="text-muted-foreground text-[11px]">
                    {t('seshat.graph.insightsNodes')}
                  </div>
                </div>
                <div className="bg-[var(--surface-well)] rounded-xl px-3 py-2">
                  <div className="text-sm font-semibold text-foreground tabular-nums">
                    {graphInsights.total_edges}
                  </div>
                  <div className="text-muted-foreground text-[11px]">
                    {t('seshat.graph.kpiRelations')}
                  </div>
                </div>
                <div className="bg-[var(--surface-well)] rounded-xl px-3 py-2">
                  <div className="text-sm font-semibold text-foreground tabular-nums">
                    {graphInsights.connected_components}
                  </div>
                  <div className="text-muted-foreground text-[11px]">
                    {t('seshat.graph.insightsComponents')}
                  </div>
                </div>
                <div className="bg-[var(--surface-well)] rounded-xl px-3 py-2">
                  <div className="text-sm font-semibold text-foreground tabular-nums">
                    {graphInsights.isolated_nodes}
                  </div>
                  <div className="text-muted-foreground text-[11px]">
                    {t('seshat.graph.insightsIsolated')}
                  </div>
                </div>
              </div>
            </div>
          )}

          {topEntities.length > 0 && (
            <div className="space-y-2 pt-2">
              <div className="text-muted-foreground font-mono text-[10px] font-medium tracking-wider uppercase">
                {t('seshat.graph.topNodesTitle')}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {topEntities.map((item) => {
                  const style = getEntitySemanticStyle(item.type)
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => useGraphStore.getState().setSelectedNode(item.id, true)}
                      className="border-border bg-[var(--surface-well)] hover:border-[var(--brand-cobalt-border)] inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium text-foreground transition-colors"
                    >
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: style.dotColor }}
                      />
                      <span className="max-w-[180px] truncate">{item.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {graphInsights && graphInsights.duplicate_candidates.length > 0 && (
            <div className="space-y-2 pt-2">
              <div className="text-muted-foreground font-mono text-[10px] font-medium tracking-wider uppercase">
                {t('seshat.graph.duplicatesFoundTitle')} ({graphInsights.duplicate_candidates.length})
              </div>
              <div className="space-y-2">
                {graphInsights.duplicate_candidates.slice(0, 5).map((cand, idx) => (
                  <div
                    key={`${cand.source}-${cand.target}-${idx}`}
                    className="border-border bg-[var(--surface-well)] flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-foreground">
                        {cand.source} ≈ {cand.target}
                      </div>
                      <div className="text-muted-foreground text-[11px] tabular-nums">
                        {Math.round(cand.score * 100)}% {t('seshat.graph.similarityLabel')}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={pipelineBusy}
                      onClick={() => {
                        setMergeSource(cand.source)
                        setMergeTarget(cand.target)
                        setMergeOpen(true)
                      }}
                      className="border-border bg-card hover:bg-secondary shrink-0 cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium text-foreground disabled:opacity-50"
                    >
                      {t('seshat.graph.mergeButton')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        {mergeDialog}
      </aside>
    )
  }

  const style = getEntitySemanticStyle(inspected.entityType)

  return (
    <aside className="border-border bg-card flex h-full flex-col justify-between overflow-y-auto border-l p-5">
      <div className="space-y-5">
        {/* Header & description */}
        <div className="space-y-2">
          <span
            className="inline-flex rounded-md px-2.5 py-0.5 text-[11px] font-medium"
            style={{ backgroundColor: style.softBg, color: style.textColor }}
          >
            {t(style.labelKey)}
          </span>
          <h2 className="text-xl font-semibold tracking-tight text-foreground break-words">
            {inspected.entityName}
          </h2>
          {inspected.description && (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {inspected.description}
            </p>
          )}
        </div>

        {/* 3 KPI tiles */}
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-[var(--surface-well)] rounded-xl px-3 py-2.5">
            <div className="text-base font-semibold text-foreground tabular-nums">
              {inspected.relationCount}
            </div>
            <div className="text-muted-foreground text-[11px]">
              {t('seshat.graph.kpiRelations')}
            </div>
          </div>
          <div className="bg-[var(--surface-well)] rounded-xl px-3 py-2.5">
            <div className="text-base font-semibold text-foreground tabular-nums">
              {inspected.chunkCount}
            </div>
            <div className="text-muted-foreground text-[11px]">
              {t('seshat.graph.kpiChunks')}
            </div>
          </div>
          <div className="bg-[var(--surface-well)] rounded-xl px-3 py-2.5">
            <div className="text-base font-semibold text-foreground tabular-nums">
              {inspected.docCount}
            </div>
            <div className="text-muted-foreground text-[11px]">
              {t('seshat.graph.kpiDocs')}
            </div>
          </div>
        </div>

        {/* Key relations */}
        <div className="space-y-2">
          <div className="text-muted-foreground font-mono text-[10px] font-medium tracking-wider uppercase">
            {t('seshat.graph.mainRelationsTitle')}
          </div>
          {inspected.relations.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {t('seshat.graph.noRelations')}
            </p>
          ) : (
            <div className="space-y-1.5">
              {inspected.relations.map((rel, idx) => (
                <button
                  key={`${rel.neighborId}-${idx}`}
                  type="button"
                  onClick={() => useGraphStore.getState().setSelectedNode(rel.neighborId, true)}
                  className="bg-[var(--surface-well)] hover:bg-secondary flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors"
                >
                  <span className="flex min-w-0 items-center gap-1.5 font-medium text-foreground">
                    <ArrowRightIcon className="text-muted-foreground size-3 shrink-0" />
                    <span className="truncate">{rel.neighborLabel}</span>
                  </span>
                  <span className="text-muted-foreground shrink-0 truncate max-w-[110px]">
                    {rel.relationText}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom CTAs */}
      <div className="mt-6 space-y-2 pt-4 border-t border-border">
        <button
          type="button"
          onClick={() => {
            setPendingAskPrompt(
              t('seshat.graph.askAboutPrompt', { entity: inspected.entityName })
            )
            setCurrentTab('retrieval')
          }}
          className="bg-primary text-primary-foreground hover:bg-primary/90 w-full cursor-pointer rounded-xl px-4 py-2.5 text-sm font-medium transition-colors"
        >
          {t('seshat.graph.askAbout', { entity: inspected.entityName })}
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={pipelineBusy}
            onClick={handleOpenEdit}
            className="border-border bg-card hover:bg-secondary cursor-pointer rounded-xl border px-3 py-2 text-xs font-medium text-foreground transition-colors disabled:opacity-50"
          >
            {t('seshat.graph.editButton')}
          </button>
          <button
            type="button"
            disabled={pipelineBusy}
            onClick={() => {
              setMergeSource(inspected.entityName)
              setMergeTarget('')
              setMergeOpen(true)
            }}
            className="border-border bg-card hover:bg-secondary cursor-pointer rounded-xl border px-3 py-2 text-xs font-medium text-foreground transition-colors disabled:opacity-50"
          >
            {t('seshat.graph.mergeButton')}
          </button>
        </div>
      </div>

      <PropertyEditDialog
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        onSave={handleSaveEdit}
        propertyName="description"
        value={editValue}
        allowMerge={allowMerge}
        onValueChange={setEditValue}
        onAllowMergeChange={setAllowMerge}
        isSubmitting={isSavingEdit}
        errorMessage={editError}
        disableSave={pipelineBusy}
      />

      {mergeDialog}
    </aside>
  )
}
