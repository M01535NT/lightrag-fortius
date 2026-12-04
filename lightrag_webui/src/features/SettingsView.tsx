import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select'
import Button from '@/components/ui/Button'
import StatusDialog from '@/components/status/StatusDialog'
import { useSettingsStore } from '@/stores/settings'
import { useAuthStore, useBackendState } from '@/stores/state'
import { useSeshatWorkspaceStore } from '@/stores/seshatWorkspace'
import { backendBaseUrl } from '@/lib/constants'
import { SESHAT_ENTITY_LEGEND } from '@/lib/entitySemantics'
import { BookOpenIcon, ActivityIcon } from 'lucide-react'

export default function SettingsView() {
  const { t } = useTranslation()
  const language = useSettingsStore.use.language()
  const setLanguage = useSettingsStore.use.setLanguage()
  const theme = useSettingsStore.use.theme()
  const setTheme = useSettingsStore.use.setTheme()
  const apiDocsCapability = useBackendState.use.apiDocsCapability()
  const status = useBackendState.use.status()
  const { coreVersion, apiVersion } = useAuthStore()
  const activeSpace = useSeshatWorkspaceStore.use.activeSpace()
  const [statusOpen, setStatusOpen] = useState(false)

  const workspaceName = status?.configuration?.workspace || activeSpace
  const apiDocsUrl = `${backendBaseUrl}/docs?theme=${theme === 'system' ? 'auto' : theme}`

  return (
    <div className="h-full overflow-auto px-6 py-7">
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t('seshat.settings.title')}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('seshat.settings.subtitle')}
          </p>
        </div>

        {/* Active Space summary */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground">
            {t('seshat.settings.spacesTitle')}
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="seshat-card rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-foreground">{workspaceName}</span>
                <span className="bg-accent text-accent-foreground rounded-md px-2 py-0.5 text-xs font-medium">
                  {t('seshat.header.currentBadge')}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">
                {t('seshat.settings.activeWorkspaceHint')}
              </p>
            </div>
          </div>
        </section>

        {/* Two-column preferences + entity semantics */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section className="seshat-card rounded-2xl p-5 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                {t('seshat.settings.preferencesTitle')}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {t('seshat.settings.preferencesSubtitle')}
              </p>
            </div>

            <div className="space-y-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium">{t('settings.language')}</label>
                <Select
                  value={language}
                  onValueChange={(value) =>
                    setLanguage(
                      value as
                        | 'en'
                        | 'zh'
                        | 'fr'
                        | 'ar'
                        | 'zh_TW'
                        | 'ru'
                        | 'ja'
                        | 'de'
                        | 'uk'
                        | 'ko'
                        | 'vi'
                        | 'id'
                        | 'es'
                    )
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="es">Español</SelectItem>
                    <SelectItem value="en">English</SelectItem>
                    <SelectItem value="zh">中文</SelectItem>
                    <SelectItem value="fr">Français</SelectItem>
                    <SelectItem value="ar">العربية</SelectItem>
                    <SelectItem value="zh_TW">繁體中文</SelectItem>
                    <SelectItem value="ru">Русский</SelectItem>
                    <SelectItem value="ja">日本語</SelectItem>
                    <SelectItem value="de">Deutsch</SelectItem>
                    <SelectItem value="uk">Українська</SelectItem>
                    <SelectItem value="ko">한국어</SelectItem>
                    <SelectItem value="vi">Tiếng Việt</SelectItem>
                    <SelectItem value="id">Bahasa Indonesia</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium">{t('settings.theme')}</label>
                <Select
                  value={theme}
                  onValueChange={(value) => setTheme(value as 'light' | 'dark' | 'system')}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="light">{t('settings.light')}</SelectItem>
                    <SelectItem value="dark">{t('settings.dark')}</SelectItem>
                    <SelectItem value="system">{t('settings.system')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="border-border flex flex-wrap items-center gap-2 border-t pt-4">
              <Button variant="outline" size="sm" onClick={() => setStatusOpen(true)}>
                <ActivityIcon className="size-4" />
                {t('header.deploymentInfo')}
              </Button>
              {apiDocsCapability === 'available' && (
                <Button asChild variant="outline" size="sm">
                  <a href={apiDocsUrl} target="_blank" rel="noopener noreferrer">
                    <BookOpenIcon className="size-4" />
                    {t('header.apiDocs')}
                  </a>
                </Button>
              )}
              {coreVersion && apiVersion && (
                <span className="text-muted-foreground ml-auto font-mono text-xs">
                  v{coreVersion}/{apiVersion}
                </span>
              )}
            </div>
          </section>

          <section className="seshat-card rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                {t('seshat.settings.entityTypesTitle')}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {t('seshat.settings.entityTypesSubtitle')}
              </p>
            </div>

            <div className="space-y-2">
              {SESHAT_ENTITY_LEGEND.map((item) => (
                <div
                  key={item.category}
                  className="bg-[var(--surface-well)] flex items-center justify-between rounded-xl px-3.5 py-2.5"
                >
                  <span className="flex items-center gap-2.5">
                    <span
                      className="size-2.5 rounded-full"
                      style={{ backgroundColor: item.dotColor }}
                    />
                    <span className="text-sm font-medium text-foreground">
                      {t(item.labelKey)}
                    </span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t(`seshat.entityTypeHints.${item.category}`)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      <StatusDialog open={statusOpen} onOpenChange={setStatusOpen} status={status} />
    </div>
  )
}
