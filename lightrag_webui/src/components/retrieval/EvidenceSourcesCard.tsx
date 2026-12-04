import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  QueryDataChunk,
  QueryDataEntity,
  QueryDataReference,
  QueryDataRelationship
} from '@/api/lightrag'
import { getEntitySemanticStyle } from '@/lib/entitySemantics'

interface EvidenceSourcesCardProps {
  entities: QueryDataEntity[]
  relationships: QueryDataRelationship[]
  chunks: QueryDataChunk[]
  references: QueryDataReference[]
  selectedEntityName: string | null
}

function fileBasename(path?: string): string {
  if (!path) return 'Documento'
  const parts = path.split(/[\\/]/)
  return parts[parts.length - 1] || path
}

export default function EvidenceSourcesCard({
  entities,
  relationships,
  chunks,
  references,
  selectedEntityName
}: EvidenceSourcesCardProps) {
  const { t } = useTranslation()

  const activeEntity = useMemo(() => {
    if (entities.length === 0) return null
    if (selectedEntityName) {
      const found = entities.find((e) => e.entity_name === selectedEntityName)
      if (found) return found
    }
    return entities[0]
  }, [entities, selectedEntityName])

  const connectionCount = useMemo(() => {
    if (!activeEntity) return 0
    const neighbors = new Set<string>()
    for (const rel of relationships) {
      if (rel.src_id === activeEntity.entity_name) neighbors.add(rel.tgt_id)
      if (rel.tgt_id === activeEntity.entity_name) neighbors.add(rel.src_id)
    }
    return neighbors.size
  }, [activeEntity, relationships])

  const displaySources = useMemo(() => {
    if (chunks.length > 0) {
      return chunks.slice(0, 5).map((chunk, idx) => ({
        id: chunk.reference_id || String(idx + 1),
        fileName: fileBasename(chunk.file_path),
        snippet: chunk.content
      }))
    }
    return references.slice(0, 5).map((ref, idx) => ({
      id: ref.reference_id || String(idx + 1),
      fileName: fileBasename(ref.file_path),
      snippet: ''
    }))
  }, [chunks, references])

  const entityStyle = getEntitySemanticStyle(activeEntity?.entity_type)

  return (
    <section className="seshat-card rounded-2xl p-4 space-y-4">
      {activeEntity ? (
        <div className="space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-base font-semibold text-foreground leading-snug">
              {activeEntity.entity_name}
            </h3>
            <span
              className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium"
              style={{ backgroundColor: entityStyle.softBg, color: entityStyle.textColor }}
            >
              {t(entityStyle.labelKey)}
            </span>
          </div>
          {activeEntity.description && (
            <p className="text-muted-foreground line-clamp-3 text-xs leading-relaxed">
              {activeEntity.description}
            </p>
          )}
          <p className="text-muted-foreground text-xs">
            {t('seshat.ask.connectsWith', { count: connectionCount })}
          </p>
        </div>
      ) : (
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-foreground">
            {t('seshat.ask.sourcesTitle')}
          </h3>
          <p className="text-xs text-muted-foreground">
            {t('seshat.ask.noSourcesYet')}
          </p>
        </div>
      )}

      {displaySources.length > 0 && (
        <div className="space-y-2">
          <div className="text-muted-foreground font-mono text-[11px] font-medium tracking-wider uppercase">
            {t('seshat.ask.sourcesHeading')}
          </div>
          <div className="space-y-2">
            {displaySources.map((src, idx) => (
              <div
                key={`${src.id}-${idx}`}
                className="bg-[var(--surface-well)] rounded-xl p-3 text-xs leading-relaxed"
              >
                <div className="flex items-center gap-1.5 font-medium text-foreground">
                  <span className="text-primary font-mono">[{src.id}]</span>
                  <span className="truncate">{src.fileName}</span>
                </div>
                {src.snippet && (
                  <p className="text-muted-foreground mt-1 line-clamp-3 italic">
                    “{src.snippet.trim()}”
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
