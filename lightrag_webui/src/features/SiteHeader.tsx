import { useState } from 'react'
import { entryHomeHref } from '@/lib/pathPrefix'
import { backendBaseUrl } from '@/lib/constants'
import { TabsList, TabsTrigger } from '@/components/ui/Tabs'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover'
import SeshatLogo from '@/components/SeshatLogo'
import StatusDialog from '@/components/status/StatusDialog'
import { useSettingsStore } from '@/stores/settings'
import { useAuthStore, useBackendState } from '@/stores/state'
import { useSeshatWorkspaceStore } from '@/stores/seshatWorkspace'
import { navigationService } from '@/services/navigation'
import { cn } from '@/lib/utils'
import { useTranslation } from 'react-i18next'
import { ChevronDownIcon, LogOutIcon, SearchIcon, SettingsIcon } from 'lucide-react'

interface NavPillProps {
  value: string
  currentTab: string
  children: React.ReactNode
}

function NavPill({ value, currentTab, children }: NavPillProps) {
  const active = currentTab === value
  return (
    <TabsTrigger
      value={value}
      className={cn(
        'shrink-0 cursor-pointer whitespace-nowrap rounded-lg px-2 py-1 text-xs font-medium transition-[color,background-color,box-shadow] duration-150 ease-[var(--ease-seshat)] sm:px-3.5 sm:py-1.5 sm:text-sm',
        active
          ? '!bg-[var(--ink-pill)] !text-[var(--ink-pill-foreground)] shadow-xs'
          : 'text-muted-foreground hover:bg-secondary/70 hover:text-foreground'
      )}
    >
      {children}
    </TabsTrigger>
  )
}

export default function SiteHeader() {
  const { t } = useTranslation()
  const currentTab = useSettingsStore.use.currentTab()
  const setCurrentTab = useSettingsStore.use.setCurrentTab()
  const { isGuestMode, username } = useAuthStore()
  const health = useBackendState.use.health()
  const pipelineActive = useBackendState.use.pipelineActive()
  const status = useBackendState.use.status()
  const spaces = useSeshatWorkspaceStore.use.spaces()
  const activeSpaceId = useSeshatWorkspaceStore.use.activeSpaceId()
  const activeSpace = useSeshatWorkspaceStore.use.activeSpace()
  const setActiveSpace = useSeshatWorkspaceStore.use.setActiveSpace()

  const [spaceOpen, setSpaceOpen] = useState(false)
  const [statusDialogOpen, setStatusDialogOpen] = useState(false)

  const activeSpaceObj = spaces.find((s) => s.id === activeSpaceId)
  const workspaceName =
    activeSpaceId === 'default'
      ? status?.configuration?.workspace || activeSpaceObj?.name || activeSpace
      : activeSpaceObj?.name || activeSpace

  const handleLogout = () => {
    navigationService.navigateToUnauthenticated()
  }

  return (
    <header className="border-border bg-card/95 sticky top-0 z-40 flex h-14 w-full shrink-0 items-center justify-between gap-2 border-b px-3 backdrop-blur-sm sm:gap-4 sm:px-5">
      {/* Left: Brand + Space selector + Navigation */}
      <div className="flex min-w-0 flex-1 items-center gap-2 lg:gap-4">
        <a
          href={entryHomeHref(window.location.pathname)}
          className="flex shrink-0 items-center rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <SeshatLogo />
        </a>

        <Popover open={spaceOpen} onOpenChange={setSpaceOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="border-border bg-card hover:bg-secondary/60 text-foreground hidden cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium shadow-2xs transition-colors lg:inline-flex"
            >
              <span className="text-muted-foreground">{t('seshat.header.spacePrefix')}</span>
              <span className="max-w-[140px] truncate">{workspaceName}</span>
              <ChevronDownIcon className="text-muted-foreground size-3.5 shrink-0" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-64 p-2">
            <div className="px-2 py-1.5 text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              {t('seshat.header.activeSpace')}
            </div>
            <div className="max-h-56 space-y-1 overflow-y-auto">
              {spaces.map((sp) => {
                const isCurrent = sp.id === activeSpaceId
                const label =
                  sp.isBackendDefault && status?.configuration?.workspace
                    ? status.configuration.workspace
                    : sp.name
                return (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => {
                      setActiveSpace(sp.id)
                      setSpaceOpen(false)
                    }}
                    className={cn(
                      'flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors',
                      isCurrent
                        ? 'bg-[var(--surface-well)] font-medium text-foreground'
                        : 'hover:bg-secondary text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <span className="truncate">{label}</span>
                    {isCurrent && (
                      <span className="bg-accent text-accent-foreground shrink-0 rounded px-1.5 py-0.5 text-[11px]">
                        {t('seshat.header.currentBadge')}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
            <div className="border-border mt-2 border-t pt-2">
              <button
                type="button"
                onClick={() => {
                  setSpaceOpen(false)
                  setCurrentTab('settings')
                }}
                className="hover:bg-secondary w-full cursor-pointer rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-primary transition-colors"
              >
                {t('seshat.header.manageSpaces')}
              </button>
            </div>
          </PopoverContent>
        </Popover>

        <TabsList className="h-auto min-w-0 max-w-full flex-nowrap justify-start gap-0.5 overflow-x-auto bg-transparent p-0 sm:gap-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <NavPill value="retrieval" currentTab={currentTab}>
            {t('seshat.nav.ask')}
          </NavPill>
          <NavPill value="knowledge-graph" currentTab={currentTab}>
            {t('seshat.nav.graph')}
          </NavPill>
          <NavPill value="documents" currentTab={currentTab}>
            {t('seshat.nav.documents')}
          </NavPill>
          <NavPill value="search" currentTab={currentTab}>
            {t('seshat.nav.search')}
          </NavPill>
        </TabsList>
      </div>

      {/* Right: Quick search trigger (when useful), Index status, Settings */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
        {currentTab === 'knowledge-graph' && (
          <button
            type="button"
            onClick={() => setCurrentTab('search')}
            className="border-border bg-card hover:bg-secondary/60 text-muted-foreground hidden cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors xl:inline-flex"
          >
            <SearchIcon className="size-3.5" />
            <span>{t('seshat.header.searchShortcut')}</span>
            <kbd className="bg-[var(--surface-well)] text-muted-foreground rounded px-1.5 py-0.5 font-mono text-[10px]">
              ⌘K
            </kbd>
          </button>
        )}

        <button
          type="button"
          onClick={() => setStatusDialogOpen(true)}
          className="hover:bg-secondary/70 flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors"
          title={t('header.deploymentInfo')}
        >
          <span
            className={cn(
              'size-2 rounded-full',
              !health
                ? 'bg-[var(--status-err)]'
                : pipelineActive
                  ? 'bg-[var(--brand-cobalt)] animate-pulse'
                  : 'bg-[var(--status-ok)]'
            )}
          />
          <span className="text-muted-foreground hidden lg:inline">
            {!health
              ? t('seshat.header.statusDisconnected')
              : pipelineActive
                ? t('seshat.header.statusIndexing')
                : t('seshat.header.statusUpToDate')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setCurrentTab('settings')}
          aria-label={t('seshat.nav.settings')}
          className={cn(
            'inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-[color,background-color,box-shadow] duration-150 ease-[var(--ease-seshat)] sm:px-3.5 sm:text-sm',
            currentTab === 'settings'
              ? 'bg-[var(--ink-pill)] text-[var(--ink-pill-foreground)] shadow-xs'
              : 'text-muted-foreground hover:bg-secondary/70 hover:text-foreground'
          )}
        >
          <SettingsIcon className="size-4 sm:hidden" />
          <span className="hidden sm:inline">{t('seshat.nav.settings')}</span>
        </button>

        {!isGuestMode && (
          <button
            type="button"
            onClick={handleLogout}
            title={`${t('header.logout')} (${username})`}
            aria-label={t('header.logout')}
            className="text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer rounded-lg p-1.5 transition-colors"
          >
            <LogOutIcon className="size-4" />
          </button>
        )}
      </div>

      <StatusDialog
        open={statusDialogOpen}
        onOpenChange={setStatusDialogOpen}
        status={status}
      />
      <span className="sr-only" data-backend-base={backendBaseUrl} />
    </header>
  )
}
