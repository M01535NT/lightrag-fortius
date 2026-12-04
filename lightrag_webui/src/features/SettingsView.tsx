import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ActivityIcon, BookOpenIcon, PlusIcon, RefreshCwIcon } from 'lucide-react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select'
import Checkbox from '@/components/ui/Checkbox'
import Button from '@/components/ui/Button'
import StatusDialog from '@/components/status/StatusDialog'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/Dialog'
import { useSettingsStore } from '@/stores/settings'
import { useAuthStore, useBackendState } from '@/stores/state'
import { useGraphStore } from '@/stores/graph'
import {
  useSeshatWorkspaceStore,
  type SeshatEntityTypeDef,
  type SeshatTag
} from '@/stores/seshatWorkspace'
import { triggerSeshatReindex } from '@/api/seshat'
import { backendBaseUrl } from '@/lib/constants'
import { resolveEntityCategory, type SeshatEntityCategory } from '@/lib/entitySemantics'
import { cn, errorMessage } from '@/lib/utils'

const TAG_COLOR_SWATCHES = ['#3b6ce8', '#c94a22', '#15806c', '#7c3aed', '#d97706']

export default function SettingsView() {
  const { t } = useTranslation()
  const language = useSettingsStore.use.language()
  const setLanguage = useSettingsStore.use.setLanguage()
  const theme = useSettingsStore.use.theme()
  const setTheme = useSettingsStore.use.setTheme()
  const setCurrentTab = useSettingsStore.use.setCurrentTab()

  const apiDocsCapability = useBackendState.use.apiDocsCapability()
  const status = useBackendState.use.status()
  const { coreVersion, apiVersion } = useAuthStore()
  const graphNodeCount = useGraphStore.use.graphNodeCount()
  const rawGraph = useGraphStore.use.rawGraph()

  const spaces = useSeshatWorkspaceStore.use.spaces()
  const activeSpaceId = useSeshatWorkspaceStore.use.activeSpaceId()
  const activeSpace = useSeshatWorkspaceStore.use.activeSpace()
  const setActiveSpace = useSeshatWorkspaceStore.use.setActiveSpace()
  const addSpace = useSeshatWorkspaceStore.use.addSpace()
  const deleteSpace = useSeshatWorkspaceStore.use.deleteSpace()
  const graphInsights = useSeshatWorkspaceStore.use.graphInsights()

  const tags = useSeshatWorkspaceStore.use.tags()
  const addTag = useSeshatWorkspaceStore.use.addTag()
  const updateTag = useSeshatWorkspaceStore.use.updateTag()
  const deleteTag = useSeshatWorkspaceStore.use.deleteTag()
  const autoSuggestTags = useSeshatWorkspaceStore.use.autoSuggestTags()
  const setAutoSuggestTags = useSeshatWorkspaceStore.use.setAutoSuggestTags()

  const entityTypes = useSeshatWorkspaceStore.use.entityTypes()
  const addEntityType = useSeshatWorkspaceStore.use.addEntityType()
  const updateEntityType = useSeshatWorkspaceStore.use.updateEntityType()
  const deleteEntityType = useSeshatWorkspaceStore.use.deleteEntityType()

  const [statusOpen, setStatusOpen] = useState(false)
  const [reindexing, setReindexing] = useState(false)

  // Space modal
  const [spaceDialogOpen, setSpaceDialogOpen] = useState(false)
  const [newSpaceName, setNewSpaceName] = useState('')
  const [newSpaceAccess, setNewSpaceAccess] = useState('Equipo')

  // Tag modal
  const [tagDialogOpen, setTagDialogOpen] = useState(false)
  const [editingTag, setEditingTag] = useState<SeshatTag | null>(null)
  const [tagName, setTagName] = useState('')
  const [tagColor, setTagColor] = useState(TAG_COLOR_SWATCHES[0])

  // Entity type modal
  const [typeDialogOpen, setTypeDialogOpen] = useState(false)
  const [editingType, setEditingType] = useState<SeshatEntityTypeDef | null>(null)
  const [typeName, setTypeName] = useState('')
  const [typeDescription, setTypeDescription] = useState('')
  const [typeCategory, setTypeCategory] = useState<SeshatEntityCategory>('concept')
  const [typeColor, setTypeColor] = useState(TAG_COLOR_SWATCHES[1])

  const backendWorkspaceName = status?.configuration?.workspace
  const apiDocsUrl = `${backendBaseUrl}/docs?theme=${theme === 'system' ? 'auto' : theme}`

  // Detect any raw graph entity types not yet covered by defined entityTypes
  const suggestedNewTypes = useMemo(() => {
    if (graphInsights?.suggested_entity_types?.length) {
      return graphInsights.suggested_entity_types.slice(0, 3)
    }
    if (!rawGraph) return [] as { name: string; count: number }[]
    const existingNames = new Set(entityTypes.map((et) => et.name.toLowerCase()))
    const counts = new Map<string, number>()
    for (const n of rawGraph.nodes) {
      const rawType = String(n.properties?.entity_type || '').trim()
      if (!rawType || rawType === 'unknown' || existingNames.has(rawType.toLowerCase())) continue
      counts.set(rawType, (counts.get(rawType) ?? 0) + 1)
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3)
  }, [graphInsights, rawGraph, entityTypes])

  const openNewTagDialog = () => {
    setEditingTag(null)
    setTagName('')
    setTagColor(TAG_COLOR_SWATCHES[0])
    setTagDialogOpen(true)
  }

  const openEditTagDialog = (tag: SeshatTag) => {
    setEditingTag(tag)
    setTagName(tag.name)
    setTagColor(tag.color)
    setTagDialogOpen(true)
  }

  const handleSaveTag = async () => {
    if (!tagName.trim()) return
    try {
      if (editingTag) {
        await updateTag(editingTag.id, tagName, tagColor)
      } else {
        await addTag(tagName, tagColor)
      }
      setTagDialogOpen(false)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const openNewTypeDialog = () => {
    setEditingType(null)
    setTypeName('')
    setTypeDescription('')
    setTypeCategory('concept')
    setTypeColor(TAG_COLOR_SWATCHES[1])
    setTypeDialogOpen(true)
  }

  const openEditTypeDialog = (et: SeshatEntityTypeDef) => {
    setEditingType(et)
    setTypeName(et.name)
    setTypeDescription(et.description)
    setTypeCategory(et.category)
    setTypeColor(et.color)
    setTypeDialogOpen(true)
  }

  const handleSaveType = async () => {
    if (!typeName.trim()) return
    try {
      if (editingType) {
        await updateEntityType(editingType.id, typeName, typeDescription, typeColor)
      } else {
        await addEntityType(typeName, typeDescription, typeCategory, typeColor)
      }
      setTypeDialogOpen(false)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const handleReindex = async () => {
    setReindexing(true)
    try {
      const res = await triggerSeshatReindex(false)
      toast.success(res.message || t('seshat.settings.reindexStarted'))
      setCurrentTab('documents')
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setReindexing(false)
    }
  }

  return (
    <div className="h-full overflow-y-auto px-6 py-7">
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t('seshat.settings.title')}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('seshat.settings.subtitle')}
          </p>
        </div>

        {/* Spaces section */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-foreground">
              {t('seshat.settings.spacesTitle')}
            </h2>
            <Button
              size="sm"
              onClick={() => {
                setNewSpaceName('')
                setNewSpaceAccess('Equipo')
                setSpaceDialogOpen(true)
              }}
            >
              <PlusIcon className="size-4" />
              {t('seshat.settings.newSpace')}
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {spaces.map((space) => {
              const isActive = space.id === activeSpaceId
              const displayName =
                space.isBackendDefault && backendWorkspaceName
                  ? backendWorkspaceName
                  : space.name
              return (
                <div
                  key={space.id}
                  onClick={() => setActiveSpace(space.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setActiveSpace(space.id)
                    }
                  }}
                  className={cn(
                    'seshat-card cursor-pointer rounded-2xl p-4 text-left transition-[border-color,box-shadow] duration-150 ease-[var(--ease-seshat)]',
                    isActive
                      ? 'border-[var(--brand-cobalt-border)] ring-1 ring-[var(--brand-cobalt-border)]'
                      : 'hover:border-muted-foreground/30'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold text-foreground">
                      {displayName}
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {isActive && (
                        <span className="bg-accent text-accent-foreground rounded-md px-2 py-0.5 text-[11px] font-medium">
                          {t('seshat.header.currentBadge')}
                        </span>
                      )}
                      {!space.isBackendDefault && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            void deleteSpace(space.id).catch((err) => toast.error(errorMessage(err)))
                          }}
                          className="text-muted-foreground hover:text-destructive cursor-pointer rounded px-1.5 py-0.5 text-[11px]"
                        >
                          {t('documentPanel.deleteDocuments.button')}
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                    {isActive
                      ? t('seshat.settings.spaceEntitiesCount', { count: graphNodeCount })
                      : t('seshat.settings.spaceLocalHint')}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {t('seshat.settings.accessLabel')}: {space.access}
                  </p>
                </div>
              )
            })}
          </div>
        </section>

        {/* Lower 2-column grid: Tags & Entity Types */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Tags card */}
          <section className="seshat-card flex flex-col justify-between rounded-2xl p-5 space-y-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <h2 className="text-base font-semibold text-foreground">
                    {t('seshat.settings.tagsCardTitle')}
                  </h2>
                  <span className="text-xs text-muted-foreground">
                    {t('seshat.settings.inSpace', { space: backendWorkspaceName || activeSpace })}
                  </span>
                </div>
                <Button variant="outline" size="sm" onClick={openNewTagDialog}>
                  <PlusIcon className="size-3.5" />
                  {t('seshat.settings.newTag')}
                </Button>
              </div>

              {tags.length === 0 ? (
                <div className="bg-[var(--surface-well)] rounded-xl px-4 py-5 text-center text-xs text-muted-foreground">
                  {t('seshat.settings.noTagsYet')}
                </div>
              ) : (
                <div className="divide-border divide-y">
                  {tags.map((tag) => (
                    <div
                      key={tag.id}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="size-3 shrink-0 rounded-xs"
                          style={{ backgroundColor: tag.color }}
                        />
                        <span className="truncate text-sm font-medium text-foreground">
                          {tag.name}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openEditTagDialog(tag)}
                        >
                          {t('seshat.graph.editButton')}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            void deleteTag(tag.id).catch((err) => toast.error(errorMessage(err)))
                          }}
                        >
                          {t('documentPanel.deleteDocuments.button')}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <label className="bg-[var(--surface-well)] flex cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-medium text-foreground select-none">
              <Checkbox
                checked={autoSuggestTags}
                onCheckedChange={(checked) => {
                  void setAutoSuggestTags(checked === true).catch((err) =>
                    toast.error(errorMessage(err))
                  )
                }}
              />
              <span>{t('seshat.settings.autoSuggestTags')}</span>
            </label>
          </section>

          {/* Entity types card */}
          <section className="seshat-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-foreground">
                {t('seshat.settings.entityTypesTitle')}
              </h2>
              <Button variant="outline" size="sm" onClick={openNewTypeDialog}>
                <PlusIcon className="size-3.5" />
                {t('seshat.settings.addType')}
              </Button>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {t('seshat.settings.entityTypesModelHint')}
            </p>

            <div className="divide-border divide-y">
              {entityTypes.map((et) => (
                <div
                  key={et.id}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: et.color }}
                    />
                    <div className="min-w-0">
                      <span className="text-sm font-semibold text-foreground">{et.name}</span>
                      {et.description && (
                        <span className="text-muted-foreground ml-2 text-xs">
                          {et.description}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openEditTypeDialog(et)}
                    >
                      {t('seshat.graph.editButton')}
                    </Button>
                    {entityTypes.length > 1 && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          void deleteEntityType(et.id).catch((err) =>
                            toast.error(errorMessage(err))
                          )
                        }}
                      >
                        {t('documentPanel.deleteDocuments.button')}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {suggestedNewTypes.length > 0 && (
              <div className="border-[var(--brand-cobalt-border)]/70 bg-accent/70 space-y-2.5 rounded-xl border p-3.5 text-xs">
                <p className="text-foreground leading-relaxed">
                  <strong>{t('seshat.settings.suggestedTypesLead')}</strong>{' '}
                  {suggestedNewTypes.map((s) => `${s.name} (${s.count})`).join(', ')}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    onClick={async () => {
                      try {
                        for (const s of suggestedNewTypes) {
                          await addEntityType(
                            s.name,
                            '',
                            resolveEntityCategory(s.name),
                            '#3b4be8'
                          )
                        }
                        toast.success(t('seshat.settings.suggestedTypesAdded'))
                      } catch (err) {
                        toast.error(errorMessage(err))
                      }
                    }}
                  >
                    {t('seshat.settings.addSuggestedAll')}
                  </Button>
                </div>
              </div>
            )}

            <div className="border-[var(--status-warn-border)] bg-[var(--status-warn-soft)] space-y-2.5 rounded-xl border p-3.5 text-xs">
              <p className="text-[var(--status-warn)] leading-relaxed">
                {t('seshat.settings.reindexNotice')}
              </p>
              <Button
                variant="outline"
                size="sm"
                disabled={reindexing}
                onClick={() => void handleReindex()}
                className="border-[var(--status-warn-border)] bg-card"
              >
                <RefreshCwIcon className={cn('size-3.5', reindexing && 'animate-spin')} />
                {t('seshat.settings.reindexButton')}
              </Button>
            </div>
          </section>
        </div>

        {/* App preferences card */}
        <section className="seshat-card rounded-2xl p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                {t('seshat.settings.preferencesTitle')}
              </h2>
              <p className="text-xs text-muted-foreground">
                {t('seshat.settings.preferencesSubtitle')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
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
                <span className="text-muted-foreground font-mono text-xs">
                  v{coreVersion}/{apiVersion}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
        </section>
      </div>

      {/* Dialog: New Space */}
      <Dialog open={spaceDialogOpen} onOpenChange={setSpaceDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('seshat.settings.newSpace')}</DialogTitle>
            <DialogDescription>{t('seshat.settings.newSpaceDesc')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <input
              type="text"
              value={newSpaceName}
              onChange={(e) => setNewSpaceName(e.target.value)}
              placeholder={t('seshat.settings.spaceNamePlaceholder')}
              className="border-input bg-card text-foreground focus:ring-ring w-full rounded-xl border px-3 py-2 text-sm focus:ring-2 focus:outline-none"
            />
            <input
              type="text"
              value={newSpaceAccess}
              onChange={(e) => setNewSpaceAccess(e.target.value)}
              placeholder={t('seshat.settings.accessLabel')}
              className="border-input bg-card text-foreground focus:ring-ring w-full rounded-xl border px-3 py-2 text-sm focus:ring-2 focus:outline-none"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSpaceDialogOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              disabled={!newSpaceName.trim()}
              onClick={async () => {
                try {
                  await addSpace(newSpaceName, newSpaceAccess)
                  setSpaceDialogOpen(false)
                } catch (err) {
                  toast.error(errorMessage(err))
                }
              }}
            >
              {t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Tag */}
      <Dialog open={tagDialogOpen} onOpenChange={setTagDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingTag ? t('seshat.settings.editTag') : t('seshat.settings.newTag')}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <input
              type="text"
              value={tagName}
              onChange={(e) => setTagName(e.target.value)}
              placeholder={t('seshat.settings.tagNamePlaceholder')}
              className="border-input bg-card text-foreground focus:ring-ring w-full rounded-xl border px-3 py-2 text-sm focus:ring-2 focus:outline-none"
            />
            <div className="flex items-center gap-2">
              {TAG_COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setTagColor(swatch)}
                  className={cn(
                    'size-6 cursor-pointer rounded-md transition-transform',
                    tagColor === swatch && 'ring-2 ring-ring ring-offset-2 scale-105'
                  )}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTagDialogOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button disabled={!tagName.trim()} onClick={handleSaveTag}>
              {t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Entity Type */}
      <Dialog open={typeDialogOpen} onOpenChange={setTypeDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingType ? t('seshat.settings.editType') : t('seshat.settings.addType')}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <input
              type="text"
              value={typeName}
              onChange={(e) => setTypeName(e.target.value)}
              placeholder={t('seshat.settings.typeNamePlaceholder')}
              className="border-input bg-card text-foreground focus:ring-ring w-full rounded-xl border px-3 py-2 text-sm focus:ring-2 focus:outline-none"
            />
            <input
              type="text"
              value={typeDescription}
              onChange={(e) => setTypeDescription(e.target.value)}
              placeholder={t('seshat.settings.typeDescPlaceholder')}
              className="border-input bg-card text-foreground focus:ring-ring w-full rounded-xl border px-3 py-2 text-sm focus:ring-2 focus:outline-none"
            />
            <div className="flex items-center gap-2">
              {TAG_COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setTypeColor(swatch)}
                  className={cn(
                    'size-6 cursor-pointer rounded-full transition-transform',
                    typeColor === swatch && 'ring-2 ring-ring ring-offset-2 scale-105'
                  )}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTypeDialogOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button disabled={!typeName.trim()} onClick={handleSaveType}>
              {t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <StatusDialog open={statusOpen} onOpenChange={setStatusOpen} status={status} />
    </div>
  )
}
