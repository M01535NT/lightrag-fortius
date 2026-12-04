import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { QueryDataEntity, QueryDataRelationship } from '@/api/lightrag'
import { getEntitySemanticStyle, SESHAT_ENTITY_LEGEND } from '@/lib/entitySemantics'

interface EvidenceGraphCardProps {
  entities: QueryDataEntity[]
  relationships: QueryDataRelationship[]
  selectedEntityName: string | null
  onSelectEntity: (name: string) => void
  onOpenFullGraph: (focusEntity?: string | null) => void
  isLoading?: boolean
}

interface PositionedNode {
  name: string
  entityType?: string
  x: number
  y: number
  isCenter: boolean
}

export default function EvidenceGraphCard({
  entities,
  relationships,
  selectedEntityName,
  onSelectEntity,
  onOpenFullGraph,
  isLoading = false
}: EvidenceGraphCardProps) {
  const { t } = useTranslation()

  const { nodes, edges } = useMemo(() => {
    const unique: QueryDataEntity[] = []
    const seen = new Set<string>()
    for (const ent of entities) {
      if (ent.entity_name && !seen.has(ent.entity_name)) {
        seen.add(ent.entity_name)
        unique.push(ent)
      }
      if (unique.length >= 8) break
    }

    if (unique.length === 0) {
      return { nodes: [] as PositionedNode[], edges: [] as { x1: number; y1: number; x2: number; y2: number; active: boolean }[] }
    }

    const centerName =
      (selectedEntityName && seen.has(selectedEntityName) ? selectedEntityName : unique[0].entity_name)
    const centerIdx = unique.findIndex((e) => e.entity_name === centerName)
    const center = unique[centerIdx >= 0 ? centerIdx : 0]
    const satellites = unique.filter((e) => e.entity_name !== center.entity_name)

    const cx = 190
    const cy = 128
    const rx = 124
    const ry = 82

    const placed: PositionedNode[] = [
      {
        name: center.entity_name,
        entityType: center.entity_type,
        x: cx,
        y: cy,
        isCenter: true
      }
    ]

    satellites.forEach((sat, idx) => {
      const angle = (-Math.PI / 2) + (2 * Math.PI * idx) / Math.max(satellites.length, 1)
      placed.push({
        name: sat.entity_name,
        entityType: sat.entity_type,
        x: Math.round(cx + rx * Math.cos(angle)),
        y: Math.round(cy + ry * Math.sin(angle)),
        isCenter: false
      })
    })

    const posMap = new Map(placed.map((n) => [n.name, n]))
    const edgeList: { x1: number; y1: number; x2: number; y2: number; active: boolean }[] = []

    for (const rel of relationships) {
      const a = posMap.get(rel.src_id)
      const b = posMap.get(rel.tgt_id)
      if (a && b) {
        edgeList.push({
          x1: a.x,
          y1: a.y,
          x2: b.x,
          y2: b.y,
          active: a.name === center.entity_name || b.name === center.entity_name
        })
      }
    }

    // If relationships didn't connect visible satellites directly, connect satellites to center lightly
    if (edgeList.length === 0 && placed.length > 1) {
      for (const sat of placed.slice(1)) {
        edgeList.push({ x1: cx, y1: cy, x2: sat.x, y2: sat.y, active: false })
      }
    }

    return { nodes: placed, edges: edgeList }
  }, [entities, relationships, selectedEntityName])

  return (
    <section className="seshat-card rounded-2xl p-4">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            {t('seshat.ask.evidenceGraphTitle')}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t('seshat.ask.evidenceGraphSubtitle')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenFullGraph(selectedEntityName)}
          className="text-primary hover:underline shrink-0 cursor-pointer text-xs font-medium"
        >
          {t('seshat.ask.openGraph')}
        </button>
      </div>

      <div className="seshat-dot-grid border-border relative h-[256px] w-full overflow-hidden rounded-xl border bg-[var(--surface-well)]/60">
        {isLoading && nodes.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            {t('seshat.ask.loadingEvidence')}
          </div>
        ) : nodes.length === 0 ? (
          <div className="flex h-full items-center justify-center px-6 text-center text-xs text-muted-foreground">
            {t('seshat.ask.noEvidenceGraph')}
          </div>
        ) : (
          <svg
            viewBox="0 0 380 256"
            className="h-full w-full select-none"
            role="img"
            aria-label={t('seshat.ask.evidenceGraphTitle')}
          >
            {edges.map((edge, idx) => (
              <line
                key={idx}
                x1={edge.x1}
                y1={edge.y1}
                x2={edge.x2}
                y2={edge.y2}
                stroke={edge.active ? 'var(--brand-cobalt)' : 'var(--border)'}
                strokeOpacity={edge.active ? 0.45 : 0.9}
                strokeWidth={edge.active ? 1.5 : 1}
              />
            ))}

            {nodes.map((node) => {
              const style = getEntitySemanticStyle(node.entityType)
              const selected = node.name === (selectedEntityName || nodes[0]?.name)
              const label =
                node.name.length > 18 ? `${node.name.slice(0, 17)}…` : node.name
              const pillW = Math.max(76, Math.min(138, label.length * 6.8 + 26))
              const pillH = 26
              return (
                <g
                  key={node.name}
                  transform={`translate(${node.x - pillW / 2}, ${node.y - pillH / 2})`}
                  onClick={() => onSelectEntity(node.name)}
                  className="cursor-pointer"
                >
                  <rect
                    width={pillW}
                    height={pillH}
                    rx={13}
                    fill="var(--card)"
                    stroke={selected ? 'var(--brand-cobalt)' : 'var(--border)'}
                    strokeWidth={selected ? 1.75 : 1}
                  />
                  <circle cx={12} cy={pillH / 2} r={3.5} fill={style.dotColor} />
                  <text
                    x={21}
                    y={pillH / 2 + 3.5}
                    fontSize={10.5}
                    fontWeight={selected ? 600 : 500}
                    fill="var(--foreground)"
                    style={{ fontFamily: 'var(--font-sans)' }}
                  >
                    {label}
                  </text>
                </g>
              )
            })}
          </svg>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1">
        {SESHAT_ENTITY_LEGEND.map((item) => (
          <span key={item.category} className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: item.dotColor }}
            />
            {t(item.labelKey)}
          </span>
        ))}
      </div>
    </section>
  )
}
