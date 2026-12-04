import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { copyToClipboard } from '@/utils/clipboard'
import { queryData, type QueryDataResponse, type QueryMode } from '@/api/lightrag'
import { useSettingsStore } from '@/stores/settings'
import { useQuerySettingsStore } from '@/stores/querySettings'
import { useWebuiRetrievalHistoryStore } from '@/stores/webuiRetrievalHistory'
import { useQuerySession } from '@/features/retrieval/useQuerySession'
import { prepareQueryInput, SUPPORTED_QUERY_MODES } from '@/features/retrieval/queryInput'
import { ChatMessage } from '@/components/retrieval/ChatMessage'
import SeshatQueryComposer from '@/components/retrieval/SeshatQueryComposer'
import QueryTraceCard from '@/components/retrieval/QueryTraceCard'
import EvidenceGraphCard from '@/components/retrieval/EvidenceGraphCard'
import EvidenceSourcesCard from '@/components/retrieval/EvidenceSourcesCard'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover'
import { SparklesIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

const COMPARE_MODES: { mode: QueryMode; labelKey: string }[] = [
  { mode: 'mix', labelKey: 'seshat.ask.lenses.mix' },
  { mode: 'local', labelKey: 'seshat.ask.lenses.local' },
  { mode: 'global', labelKey: 'seshat.ask.lenses.global' },
  { mode: 'hybrid', labelKey: 'seshat.ask.lenses.hybrid' },
  { mode: 'naive', labelKey: 'seshat.ask.lenses.naive' }
]

const STARTER_PROMPTS_KEY = [
  'seshat.ask.starter1',
  'seshat.ask.starter2',
  'seshat.ask.starter3'
]

export default function RetrievalView() {
  const { t } = useTranslation()
  const currentTab = useSettingsStore.use.currentTab()
  const setCurrentTab = useSettingsStore.use.setCurrentTab()
  const setQueryLabel = useSettingsStore.use.setQueryLabel()
  const isRetrievalTabActive = currentTab === 'retrieval'

  const [evidenceByTurnIndex, setEvidenceByTurnIndex] = useState<
    Record<number, QueryDataResponse>
  >({})
  const [evidenceLoadingTurn, setEvidenceLoadingTurn] = useState<number | null>(null)
  const [selectedTurnIndex, setSelectedTurnIndex] = useState<number | null>(null)
  const [selectedEntityName, setSelectedEntityName] = useState<string | null>(null)
  const [mobileEvidenceOpen, setMobileEvidenceOpen] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const getQuerySettingsSnapshot = useCallback(
    () => useQuerySettingsStore.getState().querySettings,
    []
  )

  const onUserPromptUsed = useCallback((prompt: string) => {
    useSettingsStore.getState().addUserPromptToHistory(prompt)
  }, [])

  const session = useQuerySession({
    historyStore: useWebuiRetrievalHistoryStore,
    getQuerySettingsSnapshot,
    onUserPromptUsed
  })

  // Auto-scroll when a new turn arrives
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [session.messages.length, session.isLoading])

  const fetchEvidenceForTurn = useCallback(
    async (turnIndex: number, query: string, mode: QueryMode) => {
      if (mode === 'bypass') return
      setEvidenceLoadingTurn(turnIndex)
      try {
        const snapshot = getQuerySettingsSnapshot()
        const res = await queryData({
          ...snapshot,
          query,
          mode,
          stream: false
        })
        setEvidenceByTurnIndex((prev) => ({ ...prev, [turnIndex]: res }))
        const firstEntity = res.data?.entities?.[0]?.entity_name ?? null
        setSelectedEntityName(firstEntity)
      } catch {
        // Non-blocking: the streamed answer still stands even if /query/data fails.
      } finally {
        setEvidenceLoadingTurn((prev) => (prev === turnIndex ? null : prev))
      }
    },
    [getQuerySettingsSnapshot]
  )

  const handleSend = useCallback(
    (input: string, explicitMode?: QueryMode): string | null => {
      const baseMode = explicitMode ?? getQuerySettingsSnapshot().mode
      const prepared = prepareQueryInput(input, baseMode)
      if (!prepared.ok) {
        return t(`retrievePanel.retrieval.${prepared.error}`, {
          modes: SUPPORTED_QUERY_MODES.join(', ')
        })
      }

      const effectiveMode = prepared.modeOverride ?? baseMode
      const turnIndex = session.messages.length + 1
      setSelectedTurnIndex(turnIndex)

      void session.submitQuery(prepared.query, {
        modeOverride: prepared.modeOverride ?? explicitMode,
        displayedInput: input
      })
      void fetchEvidenceForTurn(turnIndex, prepared.query, effectiveMode)
      return null
    },
    [getQuerySettingsSnapshot, session, t, fetchEvidenceForTurn]
  )

  const handleClear = useCallback(() => {
    session.clearMessages()
    setEvidenceByTurnIndex({})
    setSelectedTurnIndex(null)
    setSelectedEntityName(null)
  }, [session])

  const handleCopy = useCallback(
    async (text: string) => {
      const res = await copyToClipboard(text)
      if (res.success) {
        toast.success(t('retrievePanel.chatMessage.copySuccess'))
      } else {
        toast.error(t('retrievePanel.chatMessage.copyFailed'))
      }
    },
    [t]
  )

  const openFullGraph = useCallback(
    (focusEntity?: string | null) => {
      if (focusEntity) {
        setQueryLabel(focusEntity)
      }
      setCurrentTab('knowledge-graph')
    },
    [setCurrentTab, setQueryLabel]
  )

  // Determine which assistant turn drives the right evidence rail
  const latestAssistantIndex = useMemo(() => {
    for (let i = session.messages.length - 1; i >= 0; i--) {
      if (session.messages[i].role === 'assistant') return i
    }
    return null
  }, [session.messages])

  const activeTurnIndex =
    selectedTurnIndex !== null && session.messages[selectedTurnIndex]?.role === 'assistant'
      ? selectedTurnIndex
      : latestAssistantIndex

  const activeEvidence =
    activeTurnIndex !== null ? evidenceByTurnIndex[activeTurnIndex] ?? null : null
  const activeEntities = activeEvidence?.data?.entities ?? []
  const activeRelationships = activeEvidence?.data?.relationships ?? []
  const activeChunks = activeEvidence?.data?.chunks ?? []
  const activeReferences = activeEvidence?.data?.references ?? []
  const mobileEvidenceCount = activeEntities.length + activeChunks.length

  return (
    <div className="mx-auto flex h-full max-w-[1440px] flex-col gap-3 overflow-hidden px-3 py-3 sm:px-5 sm:py-4 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
      {/* Mobile view switcher (< lg): full vertical space for either Conversation or Evidence */}
      <div
        role="tablist"
        aria-label={t('seshat.ask.mobileViewSwitcher')}
        className="bg-[var(--surface-well)] inline-flex w-full shrink-0 items-center rounded-xl p-0.5 lg:hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={!mobileEvidenceOpen}
          onClick={() => setMobileEvidenceOpen(false)}
          className={cn(
            'flex-1 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-[color,background-color,box-shadow] duration-150 ease-[var(--ease-seshat)]',
            !mobileEvidenceOpen
              ? 'bg-card text-foreground shadow-2xs'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {t('seshat.ask.mobileConversationTab')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileEvidenceOpen}
          onClick={() => setMobileEvidenceOpen(true)}
          className={cn(
            'flex-1 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-[color,background-color,box-shadow] duration-150 ease-[var(--ease-seshat)]',
            mobileEvidenceOpen
              ? 'bg-card text-foreground shadow-2xs'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          <span>{t('seshat.ask.mobileEvidenceTab')}</span>
          {mobileEvidenceCount > 0 && (
            <span className="bg-accent text-accent-foreground ml-1.5 rounded-full px-1.5 py-0.5 font-mono text-[10px] tabular-nums">
              {mobileEvidenceCount}
            </span>
          )}
        </button>
      </div>

      {/* Left column: conversation + trace + floating composer */}
      <div className={cn('min-h-0 flex-1 flex-col gap-3 overflow-hidden sm:gap-3.5', mobileEvidenceOpen ? 'hidden lg:flex' : 'flex')}>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          {session.messages.length === 0 ? (
            <div className="seshat-card flex flex-col items-start justify-center gap-4 rounded-2xl p-4 sm:p-6 lg:p-8">
              <div className="bg-accent text-accent-foreground inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium">
                <SparklesIcon className="size-3.5" />
                <span>{t('seshat.ask.emptyBadge')}</span>
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl font-semibold tracking-tight text-foreground">
                  {t('seshat.ask.emptyTitle')}
                </h1>
                <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
                  {t('seshat.ask.emptyDescription')}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {STARTER_PROMPTS_KEY.map((key) => {
                  const promptText = t(key)
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleSend(promptText)}
                      className="border-border bg-[var(--surface-well)] hover:border-[var(--brand-cobalt-border)] hover:bg-accent cursor-pointer rounded-xl border px-3.5 py-2 text-left text-xs font-medium text-foreground transition-colors"
                    >
                      {promptText}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : (
            session.messages.map((msg, idx) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id || idx} className="flex justify-end">
                    <div className="bg-[var(--ink-pill)] text-[var(--ink-pill-foreground)] max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-xs">
                      {msg.content}
                    </div>
                  </div>
                )
              }

              const turnEvidence = evidenceByTurnIndex[idx]
              const isLatest = idx === latestAssistantIndex
              const isSelected = idx === activeTurnIndex
              const modeUsed =
                turnEvidence?.metadata?.query_mode ||
                useQuerySettingsStore.getState().querySettings.mode ||
                'mix'
              const modeLabel = t(`seshat.ask.lenses.${modeUsed}`, {
                defaultValue: modeUsed
              })
              const prevUserQuery =
                idx > 0 && session.messages[idx - 1]?.role === 'user'
                  ? session.messages[idx - 1].content
                  : null

              const eCount = turnEvidence?.data?.entities?.length ?? 0
              const rCount = turnEvidence?.data?.relationships?.length ?? 0
              const cCount = turnEvidence?.data?.chunks?.length ?? 0

              return (
                <div key={msg.id || idx} className="space-y-3">
                  <article
                    onClick={() => {
                      setSelectedTurnIndex(idx)
                      setSelectedEntityName(
                        turnEvidence?.data?.entities?.[0]?.entity_name ?? null
                      )
                    }}
                    className={cn(
                      'seshat-card rounded-2xl p-4 transition-colors sm:p-5',
                      isSelected && 'border-[var(--brand-cobalt-border)]'
                    )}
                  >
                    <div className="mb-3 flex flex-wrap items-center gap-2.5">
                      <span className="bg-accent text-accent-foreground rounded-md px-2 py-0.5 text-xs font-medium">
                        {t('seshat.ask.lensBadge', { lens: modeLabel })}
                      </span>
                      {turnEvidence && (
                        <span className="text-muted-foreground text-xs tabular-nums">
                          {t('seshat.ask.evidenceSummary', {
                            entities: eCount,
                            relations: rCount,
                            chunks: cCount
                          })}
                        </span>
                      )}
                    </div>

                    <div className="prose dark:prose-invert max-w-none text-sm leading-relaxed">
                      <ChatMessage
                        message={msg}
                        isTabActive={isRetrievalTabActive}
                        activeProgress={isLatest ? session.queryProgress : null}
                        isQuerying={isLatest && session.isLoading}
                      />
                    </div>

                    {!msg.isError && msg.content && (
                      <div className="mt-4 flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            void handleCopy(msg.content)
                          }}
                          className="border-border bg-card hover:bg-secondary cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium text-foreground transition-colors"
                        >
                          {t('documentPanel.documentManager.details.copyButton')}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            openFullGraph(
                              turnEvidence?.data?.entities?.[0]?.entity_name ?? null
                            )
                          }}
                          className="border-border bg-card hover:bg-secondary cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium text-foreground transition-colors"
                        >
                          {t('seshat.ask.viewInFullGraph')}
                        </button>
                        {prevUserQuery && (
                          <Popover>
                            <PopoverTrigger asChild>
                              <button
                                type="button"
                                onClick={(e) => e.stopPropagation()}
                                className="border-border bg-card hover:bg-secondary cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium text-foreground transition-colors"
                              >
                                {t('seshat.ask.compareLens')}
                              </button>
                            </PopoverTrigger>
                            <PopoverContent align="start" className="w-52 p-1.5">
                              <div className="text-muted-foreground px-2 py-1 text-[11px] font-medium">
                                {t('seshat.ask.chooseCompareLens')}
                              </div>
                              {COMPARE_MODES.map((m) => (
                                <button
                                  key={m.mode}
                                  type="button"
                                  onClick={() => {
                                    useQuerySettingsStore
                                      .getState()
                                      .updateQuerySettings({ mode: m.mode })
                                    handleSend(prevUserQuery, m.mode)
                                  }}
                                  className="hover:bg-secondary flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-foreground"
                                >
                                  <span>{t(m.labelKey)}</span>
                                  {m.mode === modeUsed && (
                                    <span className="text-primary text-[10px]">●</span>
                                  )}
                                </button>
                              ))}
                            </PopoverContent>
                          </Popover>
                        )}
                      </div>
                    )}
                  </article>

                  {isSelected && (
                    <QueryTraceCard
                      evidence={turnEvidence}
                      isLoading={evidenceLoadingTurn === idx}
                    />
                  )}
                </div>
              )
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        <SeshatQueryComposer
          isLoading={session.isLoading}
          stopDisabled={session.stopDisabled}
          onSend={handleSend}
          onStop={session.handleStop}
          onClear={handleClear}
          hasMessages={session.messages.length > 0}
        />
      </div>

      {/* Right column: Evidence Graph + Selected Entity & Sources */}
      <aside className={cn('min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-0.5', mobileEvidenceOpen ? 'flex' : 'hidden lg:flex')}>
        <EvidenceGraphCard
          entities={activeEntities}
          relationships={activeRelationships}
          selectedEntityName={selectedEntityName}
          onSelectEntity={setSelectedEntityName}
          onOpenFullGraph={openFullGraph}
          isLoading={
            activeTurnIndex !== null && evidenceLoadingTurn === activeTurnIndex
          }
        />
        <EvidenceSourcesCard
          entities={activeEntities}
          relationships={activeRelationships}
          chunks={activeChunks}
          references={activeReferences}
          selectedEntityName={selectedEntityName}
        />
      </aside>
    </div>
  )
}
