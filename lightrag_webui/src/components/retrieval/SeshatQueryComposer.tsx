import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowRightIcon, CircleAlertIcon, EraserIcon, SlidersHorizontalIcon, SquareIcon, XIcon } from 'lucide-react'
import type { QueryMode } from '@/api/lightrag'
import { useQuerySettingsStore } from '@/stores/querySettings'
import { useBackendState } from '@/stores/state'
import { useSeshatWorkspaceStore } from '@/stores/seshatWorkspace'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover'
import QuerySettings from '@/components/retrieval/QuerySettings'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from '@/components/ui/AlertDialog'
import { cn, isImeComposing } from '@/lib/utils'

interface SeshatQueryComposerProps {
  isLoading: boolean
  stopDisabled: boolean
  onSend: (input: string) => string | null
  onStop: () => void
  onClear: () => void
  hasMessages: boolean
}

const LENS_OPTIONS: { mode: QueryMode; labelKey: string; hintKey: string }[] = [
  { mode: 'mix', labelKey: 'seshat.ask.lenses.mix', hintKey: 'seshat.ask.lensHints.mix' },
  { mode: 'local', labelKey: 'seshat.ask.lenses.local', hintKey: 'seshat.ask.lensHints.local' },
  { mode: 'global', labelKey: 'seshat.ask.lenses.global', hintKey: 'seshat.ask.lensHints.global' },
  { mode: 'hybrid', labelKey: 'seshat.ask.lenses.hybrid', hintKey: 'seshat.ask.lensHints.hybrid' },
  { mode: 'naive', labelKey: 'seshat.ask.lenses.naive', hintKey: 'seshat.ask.lensHints.naive' }
]

export default function SeshatQueryComposer({
  isLoading,
  stopDisabled,
  onSend,
  onStop,
  onClear,
  hasMessages
}: SeshatQueryComposerProps) {
  const { t } = useTranslation()
  const [inputValue, setInputValue] = useState('')
  const [inputError, setInputError] = useState('')
  const [clearDialogOpen, setClearDialogOpen] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const querySettings = useQuerySettingsStore.use.querySettings()
  const updateQuerySettings = useQuerySettingsStore.use.updateQuerySettings()
  const status = useBackendState.use.status()
  const activeSpace = useSeshatWorkspaceStore.use.activeSpace()
  const pendingAskPrompt = useSeshatWorkspaceStore.use.pendingAskPrompt()
  const setPendingAskPrompt = useSeshatWorkspaceStore.use.setPendingAskPrompt()

  const workspaceName = status?.configuration?.workspace || activeSpace
  const currentLens = LENS_OPTIONS.find((l) => l.mode === querySettings.mode) ?? LENS_OPTIONS[0]

  const adjustHeight = useCallback((el: HTMLTextAreaElement) => {
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 130)}px`
  }, [])

  useEffect(() => {
    if (!pendingAskPrompt) return
    setInputValue(pendingAskPrompt)
    setPendingAskPrompt(null)
    requestAnimationFrame(() => {
      if (textareaRef.current) {
        adjustHeight(textareaRef.current)
        textareaRef.current.focus()
      }
    })
  }, [pendingAskPrompt, setPendingAskPrompt, adjustHeight])

  const submit = useCallback(() => {
    if (!inputValue.trim() || isLoading) return
    const err = onSend(inputValue)
    if (err) {
      setInputError(err)
      return
    }
    setInputError('')
    setInputValue('')
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }
  }, [inputValue, isLoading, onSend])

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (isImeComposing(e)) return
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        submit()
      }
    },
    [submit]
  )

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="seshat-card relative rounded-2xl p-3 shadow-[var(--shadow-elevated)] sm:p-3.5"
      role="search"
    >
      {inputError && (
        <div
          role="alert"
          className="border-destructive/35 bg-card text-destructive absolute inset-x-0 bottom-full z-20 mb-2 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs shadow-md"
        >
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" />
          <span className="flex-1">{inputError}</span>
          <button
            type="button"
            onClick={() => setInputError('')}
            className="text-destructive/80 hover:text-destructive cursor-pointer"
            aria-label={t('retrievePanel.retrieval.dismissError')}
          >
            <XIcon className="size-3.5" />
          </button>
        </div>
      )}

      {/* Top context strip */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted-foreground mr-0.5">{t('seshat.ask.searchIn')}</span>
          <span className="border-[var(--brand-cobalt-border)] bg-accent text-accent-foreground inline-flex max-w-[160px] items-center truncate rounded-full border px-2.5 py-0.5 font-medium sm:max-w-[240px]">
            {workspaceName}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {hasMessages && (
            <AlertDialog open={clearDialogOpen} onOpenChange={setClearDialogOpen}>
              <AlertDialogTrigger asChild>
                <button
                  type="button"
                  disabled={isLoading}
                  className="text-muted-foreground hover:bg-secondary hover:text-foreground inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs transition-colors disabled:opacity-50"
                >
                  <EraserIcon className="size-3.5" />
                  <span>{t('retrievePanel.retrieval.clear')}</span>
                </button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t('retrievePanel.retrieval.clearConfirmTitle')}</AlertDialogTitle>
                  <AlertDialogDescription>
                    {t('retrievePanel.retrieval.clearConfirmDescription')}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t('retrievePanel.retrieval.clearConfirmCancel')}</AlertDialogCancel>
                  <AlertDialogAction onClick={() => { onClear(); setClearDialogOpen(false) }}>
                    {t('retrievePanel.retrieval.clearConfirmButton')}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}

          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="text-muted-foreground hover:bg-secondary hover:text-foreground inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs transition-colors"
              >
                <SlidersHorizontalIcon className="size-3.5" />
                <span className="hidden sm:inline">{t('retrievePanel.querySettings.parametersTitle')}</span>
              </button>
            </PopoverTrigger>
            <PopoverContent side="top" align="end" className="w-[min(340px,calc(100vw-2rem))] max-h-[70vh] overflow-y-auto p-3">
              <QuerySettings />
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {/* Textarea */}
      <textarea
        ref={textareaRef}
        rows={1}
        value={inputValue}
        onChange={(e) => {
          setInputValue(e.target.value)
          adjustHeight(e.target)
        }}
        onKeyDown={handleKeyDown}
        placeholder={t('seshat.ask.composerPlaceholder')}
        className="text-foreground placeholder:text-muted-foreground w-full resize-none bg-transparent py-1.5 text-sm leading-relaxed focus:outline-none"
      />

      {/* Bottom lens switcher + submit CTA */}
      <div className="mt-2 flex items-center justify-between gap-2 pt-1">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="bg-[var(--surface-well)] flex max-w-full items-center overflow-x-auto rounded-xl p-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {LENS_OPTIONS.map((item) => {
              const active = querySettings.mode === item.mode
              return (
                <button
                  key={item.mode}
                  type="button"
                  onClick={() => updateQuerySettings({ mode: item.mode })}
                  className={cn(
                    'shrink-0 whitespace-nowrap cursor-pointer rounded-lg px-2 py-1 text-xs font-medium transition-[color,background-color,box-shadow] duration-150 ease-[var(--ease-seshat)] sm:px-2.5',
                    active
                      ? 'bg-card text-foreground shadow-2xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {t(item.labelKey)}
                </button>
              )
            })}
          </div>
          <span className="text-muted-foreground hidden truncate text-xs md:inline">
            {t(currentLens.hintKey)}
          </span>
        </div>

        {isLoading ? (
          <button
            type="button"
            onClick={onStop}
            disabled={stopDisabled}
            aria-label={t('retrievePanel.retrieval.stop')}
            className="bg-destructive text-destructive-foreground flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-xl transition-transform active:scale-95 disabled:opacity-50"
          >
            <SquareIcon className="size-4" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!inputValue.trim()}
            aria-label={t('retrievePanel.retrieval.send')}
            className="bg-primary text-primary-foreground hover:bg-primary/90 flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-xl transition-[background-color,transform,opacity] duration-150 ease-[var(--ease-seshat)] active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ArrowRightIcon className="size-4" />
          </button>
        )}
      </div>
    </form>
  )
}
