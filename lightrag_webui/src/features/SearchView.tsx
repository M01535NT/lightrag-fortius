import { Fragment, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SearchIcon, XIcon } from 'lucide-react'
import { searchSeshat, type SeshatSearchResponse } from '@/api/seshat'
import { useSettingsStore } from '@/stores/settings'
import { useBackendState } from '@/stores/state'
import { useSeshatWorkspaceStore } from '@/stores/seshatWorkspace'
import { getEntitySemanticStyle } from '@/lib/entitySemantics'
import { cn } from '@/lib/utils'

type SearchTab = 'all' | 'entities' | 'relations' | 'chunks'

interface EntityHit {
  name: string
  entityType: string
  relationCount: number
  space: string
  tags: string[]
}

interface RelationHit {
  src: string
  rel: string
  tgt: string
  space: string
}

interface ChunkHit {
  fileName: string
  space: string
  content: string
}

function HighlightText({ text, query }: { text: string; query: string }) {
  const q = query.trim()
  if (!q) return <>{text}</>
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const regex = new RegExp(`(${escaped})`, 'gi')
  const parts = text.split(regex)
  return (
    <>
      {parts.map((part, idx) =>
        part.toLowerCase() === q.toLowerCase() ? (
          <mark
            key={idx}
            className="bg-[var(--highlight-mark)] text-foreground rounded-xs px-0.5 font-semibold"
          >
            {part}
          </mark>
        ) : (
          <Fragment key={idx}>{part}</Fragment>
        )
      )}
    </>
  )
}

export default function SearchView() {
  const { t } = useTranslation()
  const health = useBackendState.use.health()
  const status = useBackendState.use.status()
  const setCurrentTab = useSettingsStore.use.setCurrentTab()
  const setQueryLabel = useSettingsStore.use.setQueryLabel()

  const spaces = useSeshatWorkspaceStore.use.spaces()
  const activeSpaceId = useSeshatWorkspaceStore.use.activeSpaceId()
  const activeSpace = useSeshatWorkspaceStore.use.activeSpace()
  const spaceEpoch = useSeshatWorkspaceStore.use.spaceEpoch()
  const tags = useSeshatWorkspaceStore.use.tags()
  const setPendingAskPrompt = useSeshatWorkspaceStore.use.setPendingAskPrompt()

  const [query, setQuery] = useState('')
  const [activeTab, setActiveTab] = useState<SearchTab>('all')
  const [scopeAllSpaces, setScopeAllSpaces] = useState(true)
  const [selectedTagId, setSelectedTagId] = useState<string | null>(null)
  const [searchResult, setSearchResult] = useState<SeshatSearchResponse | null>(null)
  const [loading, setLoading] = useState(false)

  const spaceName =
    activeSpaceId === 'default'
      ? status?.configuration?.workspace || activeSpace
      : activeSpace

  useEffect(() => {
    if (!health) return
    const controller = new AbortController()
    const trimmed = query.trim()

    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const res = await searchSeshat(
          {
            q: trimmed,
            space: scopeAllSpaces ? 'all' : activeSpaceId,
            tag: selectedTagId ?? undefined,
            kind: activeTab,
            limit: 30
          },
          controller.signal
        )
        if (!controller.signal.aborted) {
          setSearchResult(res)
        }
      } catch {
        if (!controller.signal.aborted) {
          setSearchResult(null)
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 200)

    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [query, health, scopeAllSpaces, activeSpaceId, selectedTagId, activeTab, spaceEpoch])

  const { entities, relations, chunks, distinctCategories } = useMemo(() => {
    const entityList: EntityHit[] = (searchResult?.entities ?? []).map((ent) => ({
      name: ent.name,
      entityType: ent.entity_type || 'concept',
      relationCount: ent.relation_count || 0,
      space: ent.space_name || spaceName,
      tags: []
    }))

    const relList: RelationHit[] = (searchResult?.relations ?? []).map((r) => ({
      src: r.source,
      rel: r.keywords || t('seshat.graph.connectedRelation'),
      tgt: r.target,
      space: r.space_name || spaceName
    }))

    const chunkList: ChunkHit[] = (searchResult?.chunks ?? []).map((c) => ({
      fileName: c.file_name || 'Documento',
      space: c.space_name || spaceName,
      content: c.snippet || ''
    }))

    const cats = new Set(entityList.map((e) => getEntitySemanticStyle(e.entityType).category))

    return {
      entities: entityList,
      relations: relList,
      chunks: chunkList,
      distinctCategories: cats.size
    }
  }, [searchResult, spaceName, t])

  const totalCount = entities.length + relations.length + chunks.length

  const openEntityInGraph = (name: string) => {
    setQueryLabel(name)
    setCurrentTab('knowledge-graph')
  }

  return (
    <div className="h-full overflow-y-auto px-6 py-7">
      <div className="mx-auto max-w-4xl space-y-5">
        {/* Hero search input */}
        <div className="relative">
          <SearchIcon className="text-muted-foreground pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('seshat.search.placeholder')}
            autoFocus
            className="border-primary bg-card text-foreground placeholder:text-muted-foreground focus:ring-ring/20 w-full rounded-2xl border-2 py-3.5 pr-24 pl-12 text-base shadow-sm transition-shadow focus:ring-4 focus:outline-none"
          />
          <div className="absolute top-1/2 right-3.5 flex -translate-y-1/2 items-center gap-2">
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-muted-foreground hover:text-foreground cursor-pointer rounded p-1"
                aria-label={t('retrievePanel.retrieval.clear')}
              >
                <XIcon className="size-4" />
              </button>
            )}
            <kbd className="bg-[var(--surface-well)] text-muted-foreground border-border rounded-md border px-2 py-0.5 font-mono text-xs">
              ⌘K
            </kbd>
          </div>
        </div>

        {/* Scope & tag filters */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground">{t('seshat.ask.searchIn')}</span>
          <button
            type="button"
            onClick={() => setScopeAllSpaces((prev) => !prev)}
            className={cn(
              'cursor-pointer rounded-full border px-3 py-1 font-medium transition-colors',
              scopeAllSpaces
                ? 'border-[var(--brand-cobalt-border)] bg-accent text-accent-foreground'
                : 'border-border bg-card text-foreground'
            )}
          >
            {scopeAllSpaces
              ? t('seshat.search.allSpaces', { count: spaces.length })
              : spaceName}
          </button>

          {tags.length > 0 && (
            <>
              <span className="text-muted-foreground ml-1">{t('seshat.search.tagsLabel')}</span>
              {tags.map((tag) => {
                const active = selectedTagId === tag.id
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => setSelectedTagId(active ? null : tag.id)}
                    className={cn(
                      'cursor-pointer rounded-full border px-3 py-1 font-medium transition-colors',
                      active
                        ? 'border-[var(--brand-cobalt-border)] bg-accent text-accent-foreground'
                        : 'border-border bg-card text-foreground hover:bg-secondary/60'
                    )}
                  >
                    {tag.name}
                  </button>
                )
              })}
            </>
          )}

          <button
            type="button"
            onClick={() => setCurrentTab('settings')}
            className="border-border text-muted-foreground hover:text-foreground cursor-pointer rounded-full border border-dashed px-3 py-1 font-medium transition-colors"
          >
            + {t('seshat.search.filterAction')}
          </button>
        </div>

        {/* Disambiguation amber callout when multiple contexts appear */}
        {query.trim().length >= 3 && distinctCategories > 1 && (
          <div className="border-[var(--status-warn-border)] bg-[var(--status-warn-soft)] text-[var(--status-warn)] rounded-xl border px-4 py-3 text-xs leading-relaxed">
            <strong>{t('seshat.search.disambiguationLead')}</strong>{' '}
            {t('seshat.search.disambiguationBody', { term: query.trim() })}
          </div>
        )}

        {/* Underline tab bar */}
        <div className="border-border flex items-center gap-6 border-b text-sm">
          {(
            [
              { id: 'all', label: t('seshat.search.tabs.all'), count: totalCount },
              { id: 'entities', label: t('seshat.search.tabs.entities'), count: entities.length },
              { id: 'relations', label: t('seshat.search.tabs.relations'), count: relations.length },
              { id: 'chunks', label: t('seshat.search.tabs.chunks'), count: chunks.length }
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  '-mb-px cursor-pointer border-b-2 pb-2.5 font-medium transition-colors tabular-nums',
                  active
                    ? 'border-primary text-foreground'
                    : 'text-muted-foreground hover:text-foreground border-transparent'
                )}
              >
                {tab.label} · {tab.count}
              </button>
            )
          })}
        </div>

        {loading && totalCount === 0 ? (
          <div className="text-muted-foreground py-10 text-center text-sm">
            {t('seshat.search.loading')}
          </div>
        ) : totalCount === 0 ? (
          <div className="seshat-card rounded-2xl p-8 text-center text-sm text-muted-foreground">
            {t('seshat.search.empty')}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Entities */}
            {(activeTab === 'all' || activeTab === 'entities') && entities.length > 0 && (
              <section className="space-y-2.5">
                <div className="text-muted-foreground font-mono text-[11px] font-medium tracking-wider uppercase tabular-nums">
                  {t('seshat.search.sections.entities')} · {entities.length}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {entities.map((ent) => {
                    const style = getEntitySemanticStyle(ent.entityType)
                    return (
                      <button
                        key={ent.name}
                        type="button"
                        onClick={() => openEntityInGraph(ent.name)}
                        className="seshat-card hover:border-[var(--brand-cobalt-border)] cursor-pointer rounded-2xl p-4 text-left transition-colors duration-150 ease-[var(--ease-seshat)]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-2 font-semibold text-foreground">
                            <span
                              className="size-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: style.dotColor }}
                            />
                            <span className="truncate">
                              <HighlightText text={ent.name} query={query} />
                            </span>
                          </span>
                          <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                            {ent.relationCount} {t('seshat.graph.kpiRelations')}
                          </span>
                        </div>
                        <div className="text-muted-foreground mt-1 text-xs">
                          {t(style.labelKey)} · {ent.space}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </section>
            )}

            {/* Relations */}
            {(activeTab === 'all' || activeTab === 'relations') && relations.length > 0 && (
              <section className="space-y-2.5">
                <div className="text-muted-foreground font-mono text-[11px] font-medium tracking-wider uppercase tabular-nums">
                  {t('seshat.search.sections.relations')} · {relations.length}
                </div>
                <div className="seshat-card divide-border divide-y overflow-hidden rounded-2xl">
                  {relations.map((rel, idx) => (
                    <button
                      key={`${rel.src}-${rel.tgt}-${idx}`}
                      type="button"
                      onClick={() => openEntityInGraph(rel.src)}
                      className="hover:bg-[var(--surface-well)]/70 grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-left text-xs transition-colors"
                    >
                      <span className="truncate font-semibold text-foreground">
                        <HighlightText text={rel.src} query={query} />
                      </span>
                      <span className="text-primary font-medium">{rel.rel}</span>
                      <span className="truncate font-semibold text-foreground">
                        <HighlightText text={rel.tgt} query={query} />
                      </span>
                      <span className="text-muted-foreground hidden sm:inline">{rel.space}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Text chunks */}
            {(activeTab === 'all' || activeTab === 'chunks') && chunks.length > 0 && (
              <section className="space-y-2.5">
                <div className="text-muted-foreground font-mono text-[11px] font-medium tracking-wider uppercase tabular-nums">
                  {t('seshat.search.sections.chunks')} · {chunks.length}
                </div>
                <div className="space-y-2.5">
                  {chunks.map((chunk, idx) => (
                    <div
                      key={idx}
                      className="seshat-card rounded-2xl p-4 text-xs leading-relaxed"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="font-semibold text-foreground">{chunk.fileName}</span>
                          <span className="text-muted-foreground"> · {chunk.space}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setPendingAskPrompt(
                              t('seshat.search.askFromChunkPrompt', {
                                query: query.trim(),
                                file: chunk.fileName
                              })
                            )
                            setCurrentTab('retrieval')
                          }}
                          className="text-primary hover:underline cursor-pointer font-medium"
                        >
                          {t('seshat.search.askAction')}
                        </button>
                      </div>
                      <p className="text-muted-foreground mt-1.5 line-clamp-3 italic">
                        “<HighlightText text={chunk.content.trim()} query={query} />”
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
