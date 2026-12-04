import { useState, useCallback, useEffect, useRef } from 'react'
import ThemeProvider from '@/components/ThemeProvider'
import TabVisibilityProvider from '@/contexts/TabVisibilityProvider'
import { entryHomeHref } from '@/lib/pathPrefix'
import { useBackendState, useAuthStore } from '@/stores/state'
import { useSeshatWorkspaceStore } from '@/stores/seshatWorkspace'
import { useSettingsStore, type Tab } from '@/stores/settings'
import { getAuthStatus } from '@/api/lightrag'
import {
  activateLoginIdentityFromToken,
  useIdentityEpochStore
} from '@/lib/loginIdentity'
import {
  markVersionCheckedFromLogin,
  wasVersionCheckedThisPageLoad
} from '@/lib/versionCheckCache'
import SiteHeader from '@/features/SiteHeader'
import SeshatLogo from '@/components/SeshatLogo'

import GraphViewer from '@/features/GraphViewer'
import DocumentManager from '@/features/DocumentManager'
import RetrievalView from '@/features/RetrievalView'
import SearchView from '@/features/SearchView'
import SettingsView from '@/features/SettingsView'

import { Tabs, TabsContent } from '@/components/ui/Tabs'
import ErrorBoundary from '@/components/ErrorBoundary'
import usePageRestoreGeneration from '@/hooks/usePageRestoreGeneration'
import { webuiAuthMode } from '@/lib/webuiAuthMode'

function App() {
  const enableHealthCheck = useSettingsStore.use.enableHealthCheck()
  const health = useBackendState.use.health()
  const currentTab = useSettingsStore.use.currentTab()
  const setCurrentTab = useSettingsStore.use.setCurrentTab()
  const [initializing, setInitializing] = useState(true)
  const identityEpoch = useIdentityEpochStore((s) => s.epoch)
  const versionCheckRef = useRef(false)
  const healthCheckInitializedRef = useRef(false)
  const pageRestoreGeneration = usePageRestoreGeneration()
  const isMountedRef = useRef(true)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  // Global Cmd/Ctrl+K shortcut to jump to Universal Search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCurrentTab('search')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setCurrentTab])

  // Health check - can be disabled
  useEffect(() => {
    const performHealthCheck = async () => {
      try {
        if (isMountedRef.current) {
          await useBackendState.getState().check()
        }
      } catch (error) {
        console.error('Health check error:', error)
      }
    }

    useBackendState.getState().setHealthCheckFunction(performHealthCheck)

    if (!enableHealthCheck) {
      useBackendState.getState().clearHealthCheckTimer()
      useBackendState.getState().probeApiDocsCapability()
      return
    }

    if (!healthCheckInitializedRef.current) {
      healthCheckInitializedRef.current = true
    }

    useBackendState.getState().resetHealthCheckTimer()

    return () => {
      useBackendState.getState().clearHealthCheckTimer()
    }
  }, [enableHealthCheck, pageRestoreGeneration])

  useEffect(() => {
    if (health) {
      useSeshatWorkspaceStore.getState().bootstrapFromServer()
    }
  }, [health, identityEpoch])

  // Version check - independent and executed only once
  useEffect(() => {
    const checkVersion = async () => {
      if (versionCheckRef.current) return
      versionCheckRef.current = true

      if (wasVersionCheckedThisPageLoad()) {
        setInitializing(false)
        return
      }

      try {
        setInitializing(true)

        const token = localStorage.getItem('LIGHTRAG-API-TOKEN')
        const status = await getAuthStatus()

        if (webuiAuthMode(status) === 'guest' && status.access_token) {
          activateLoginIdentityFromToken(status.access_token)
          useAuthStore.getState().login(
            status.access_token,
            true,
            status.core_version,
            status.api_version,
            status.webui_title || null,
            status.webui_description || null
          )
        } else if (
          webuiAuthMode(status) === 'account' &&
          token &&
          (status.core_version ||
            status.api_version ||
            status.webui_title ||
            status.webui_description)
        ) {
          const isGuestMode =
            status.auth_mode === 'disabled' || useAuthStore.getState().isGuestMode
          useAuthStore.getState().login(
            token,
            isGuestMode,
            status.core_version,
            status.api_version,
            status.webui_title || null,
            status.webui_description || null
          )
        }

        markVersionCheckedFromLogin()
      } catch (error) {
        console.error('Failed to get version info:', error)
      } finally {
        setInitializing(false)
      }
    }

    checkVersion()
  }, [])

  const handleTabChange = useCallback(
    (tab: string) => setCurrentTab(tab as Tab),
    [setCurrentTab]
  )

  return (
    <ThemeProvider>
      <TabVisibilityProvider>
        {initializing ? (
          <div className="bg-background text-foreground flex h-dvh w-screen flex-col">
            <header className="border-border bg-card/95 sticky top-0 z-40 flex h-14 w-full items-center border-b px-5 backdrop-blur-sm">
              <a
                href={entryHomeHref(window.location.pathname)}
                className="flex items-center"
              >
                <SeshatLogo />
              </a>
            </header>

            <div className="flex flex-1 items-center justify-center">
              <div className="text-center">
                <div className="border-primary mx-auto mb-3 h-7 w-7 animate-spin rounded-full border-2 border-t-transparent" />
                <p className="text-muted-foreground text-sm">Iniciando Seshat…</p>
              </div>
            </div>
          </div>
        ) : (
          <main className="bg-background text-foreground flex h-dvh w-screen overflow-hidden">
            <Tabs
              value={currentTab}
              className="!m-0 flex grow flex-col overflow-hidden !p-0"
              onValueChange={handleTabChange}
            >
              <SiteHeader />
              <div className="relative grow overflow-hidden">
                <TabsContent
                  value="retrieval"
                  className="absolute inset-0 overflow-hidden"
                >
                  <ErrorBoundary>
                    <RetrievalView key={identityEpoch} />
                  </ErrorBoundary>
                </TabsContent>
                <TabsContent
                  value="knowledge-graph"
                  className="absolute inset-0 overflow-hidden"
                >
                  <ErrorBoundary>
                    <GraphViewer />
                  </ErrorBoundary>
                </TabsContent>
                <TabsContent
                  value="documents"
                  className="absolute inset-0 overflow-auto"
                >
                  <ErrorBoundary>
                    <DocumentManager />
                  </ErrorBoundary>
                </TabsContent>
                <TabsContent
                  value="search"
                  className="absolute inset-0 overflow-hidden"
                >
                  <ErrorBoundary>
                    <SearchView />
                  </ErrorBoundary>
                </TabsContent>
                <TabsContent
                  value="settings"
                  className="absolute inset-0 overflow-hidden"
                >
                  <ErrorBoundary>
                    <SettingsView />
                  </ErrorBoundary>
                </TabsContent>
              </div>
            </Tabs>
          </main>
        )}
      </TabVisibilityProvider>
    </ThemeProvider>
  )
}

export default App
