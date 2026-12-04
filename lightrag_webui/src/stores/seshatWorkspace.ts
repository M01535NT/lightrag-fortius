import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { createSelectors } from '@/lib/utils'
import type { SeshatEntityCategory } from '@/lib/entitySemantics'
import { registerSeshatSpaceHeaderProvider } from '@/api/lightrag'
import {
  createSeshatSpace,
  createSeshatTag,
  deleteSeshatSpace,
  deleteSeshatTag,
  getSeshatBootstrap,
  getSeshatGraphInsights,
  setSeshatDocumentTags,
  suggestSeshatDocumentTags,
  updateSeshatEntityTypes,
  updateSeshatPreferences,
  updateSeshatTag,
  type SeshatGraphInsightsResponse,
  type SeshatSuggestTagsResponse
} from '@/api/seshat'
import { useGraphStore } from '@/stores/graph'
import { useBackendState } from '@/stores/state'

export interface SeshatSpace {
  id: string
  name: string
  access: string
  workspace?: string
  isBackendDefault?: boolean
}

export interface SeshatTag {
  id: string
  name: string
  color: string
  spaceId: string
  docCount: number
}

export interface SeshatEntityTypeDef {
  id: string
  name: string
  description: string
  category: SeshatEntityCategory
  color: string
}

interface SeshatWorkspaceState {
  // Persisted organization
  spaces: SeshatSpace[]
  activeSpaceId: string
  activeSpace: string
  tags: SeshatTag[]
  docTags: Record<string, Record<string, string[]>>
  autoSuggestTags: boolean
  entityTypes: SeshatEntityTypeDef[]
  hydrated: boolean
  spaceEpoch: number
  graphInsights: SeshatGraphInsightsResponse | null

  // Cross-view handoff
  pendingAskPrompt: string | null
  setPendingAskPrompt: (prompt: string | null) => void

  // Server sync
  bootstrapFromServer: () => Promise<void>
  fetchGraphInsights: (signal?: AbortSignal) => Promise<SeshatGraphInsightsResponse | null>

  // Space actions
  setActiveSpace: (spaceOrId: string) => void
  addSpace: (name: string, access?: string) => Promise<SeshatSpace | null>
  deleteSpace: (spaceId: string) => Promise<void>

  // Tag actions
  addTag: (name: string, color?: string) => Promise<SeshatTag | null>
  updateTag: (id: string, name: string, color: string) => Promise<void>
  deleteTag: (id: string) => Promise<void>
  setAutoSuggestTags: (enabled: boolean) => Promise<void>
  setDocumentTags: (docId: string, tagIds: string[]) => Promise<string[]>
  suggestTagsForDocument: (
    docId: string,
    filePath?: string,
    contentSummary?: string
  ) => Promise<SeshatSuggestTagsResponse>

  // Entity type actions
  addEntityType: (
    name: string,
    description: string,
    category: SeshatEntityCategory,
    color: string
  ) => Promise<void>
  updateEntityType: (
    id: string,
    name: string,
    description: string,
    color: string
  ) => Promise<void>
  deleteEntityType: (id: string) => Promise<void>

  // Legacy/query filters
  selectedQuerySpaces: string[]
  selectedQueryTags: string[]
  toggleQuerySpace: (space: string) => void
  toggleQueryTag: (tag: string) => void

  // Graph workbench runtime filters (non-persisted)
  hiddenCategories: SeshatEntityCategory[]
  graphFocusDepth: 1 | 2
  selectedDocumentFilter: string
  selectedTagFilter: string | null
  highlightDuplicates: boolean
  toggleCategory: (category: SeshatEntityCategory) => void
  setGraphFocusDepth: (depth: 1 | 2) => void
  setSelectedDocumentFilter: (docPath: string) => void
  setSelectedTagFilter: (tagId: string | null) => void
  setHighlightDuplicates: (enabled: boolean) => void
  resetGraphFilters: () => void
}

const DEFAULT_SPACES: SeshatSpace[] = [
  { id: 'default', name: 'Espacio principal', access: 'Todos', isBackendDefault: true }
]

const DEFAULT_TAGS: SeshatTag[] = []

const DEFAULT_ENTITY_TYPES: SeshatEntityTypeDef[] = [
  {
    id: 'person',
    name: 'Persona',
    description: 'Partes, testigos, organizaciones',
    category: 'person',
    color: '#3b6ce8'
  },
  {
    id: 'concept',
    name: 'Concepto',
    description: 'Obligaciones, figuras, temas clave',
    category: 'concept',
    color: '#c94a22'
  },
  {
    id: 'clause',
    name: 'Cláusula',
    description: 'Cláusulas, anexos, secciones',
    category: 'clause',
    color: '#7c3aed'
  },
  {
    id: 'norm',
    name: 'Norma',
    description: 'Leyes, códigos, artículos',
    category: 'norm',
    color: '#15806c'
  }
]

const mapTagDto = (t: {
  id: string
  name: string
  color: string
  space_id: string
  doc_count: number
}): SeshatTag => ({
  id: t.id,
  name: t.name,
  color: t.color,
  spaceId: t.space_id,
  docCount: t.doc_count
})

const useSeshatWorkspaceStoreBase = create<SeshatWorkspaceState>()(
  persist(
    (set, get) => ({
      spaces: DEFAULT_SPACES,
      activeSpaceId: 'default',
      activeSpace: 'Espacio principal',
      tags: DEFAULT_TAGS,
      docTags: {},
      autoSuggestTags: true,
      entityTypes: DEFAULT_ENTITY_TYPES,
      hydrated: false,
      spaceEpoch: 0,
      graphInsights: null,

      pendingAskPrompt: null,
      setPendingAskPrompt: (prompt) => set({ pendingAskPrompt: prompt }),

      bootstrapFromServer: async () => {
        try {
          const data = await getSeshatBootstrap()
          if (!data || !Array.isArray(data.spaces) || !Array.isArray(data.tags)) {
            return
          }
          const mappedSpaces: SeshatSpace[] = data.spaces.map((s) => ({
            id: s.id,
            name: s.name,
            access: s.access,
            workspace: s.workspace,
            isBackendDefault: s.is_backend_default
          }))
          const mappedTags: SeshatTag[] = data.tags.map(mapTagDto)
          const currentActiveId = get().activeSpaceId
          const matchedSpace =
            mappedSpaces.find((s) => s.id === currentActiveId) ?? mappedSpaces[0]

          set({
            spaces: mappedSpaces.length > 0 ? mappedSpaces : DEFAULT_SPACES,
            activeSpaceId: matchedSpace?.id ?? 'default',
            activeSpace: matchedSpace?.name ?? 'Espacio principal',
            tags: mappedTags,
            docTags: data.doc_tags ?? {},
            autoSuggestTags: data.auto_suggest_tags,
            entityTypes:
              data.entity_types.length > 0 ? data.entity_types : DEFAULT_ENTITY_TYPES,
            hydrated: true
          })
        } catch {
          // Keep persisted/local defaults if backend is unreachable
        }
      },

      fetchGraphInsights: async (signal?: AbortSignal) => {
        try {
          const insights = await getSeshatGraphInsights(signal)
          if (
            !signal?.aborted &&
            insights &&
            typeof insights === 'object' &&
            Array.isArray(insights.duplicate_candidates)
          ) {
            set({ graphInsights: insights })
            return insights
          }
          return null
        } catch {
          return null
        }
      },

      setActiveSpace: (spaceOrId: string) => {
        const state = get()
        const found = state.spaces.find(
          (s) => s.id === spaceOrId || s.name === spaceOrId
        )
        const nextName = found ? found.name : spaceOrId
        const nextId = found ? found.id : state.activeSpaceId
        if (nextId === state.activeSpaceId && nextName === state.activeSpace) {
          return
        }
        set({
          activeSpaceId: nextId,
          activeSpace: nextName,
          selectedQuerySpaces:
            state.selectedQuerySpaces.length <= 1 ? [nextName] : state.selectedQuerySpaces,
          spaceEpoch: state.spaceEpoch + 1,
          graphInsights: null,
          selectedTagFilter: null,
          selectedDocumentFilter: 'all'
        })
        useGraphStore.getState().reset()
        useBackendState.getState().check()
      },

      addSpace: async (name: string, access = 'Equipo') => {
        const trimmed = name.trim()
        if (!trimmed) return null
        const created = await createSeshatSpace(trimmed, access)
        const mapped: SeshatSpace = {
          id: created.id,
          name: created.name,
          access: created.access,
          workspace: created.workspace,
          isBackendDefault: created.is_backend_default
        }
        set((state) => ({
          spaces: [...state.spaces, mapped],
          activeSpaceId: mapped.id,
          activeSpace: mapped.name,
          spaceEpoch: state.spaceEpoch + 1,
          graphInsights: null
        }))
        useGraphStore.getState().reset()
        useBackendState.getState().check()
        return mapped
      },

      deleteSpace: async (spaceId: string) => {
        await deleteSeshatSpace(spaceId)
        const wasActive = get().activeSpaceId === spaceId
        set((state) => {
          const remaining = state.spaces.filter((s) => s.id !== spaceId)
          const fallback = remaining[0] ?? DEFAULT_SPACES[0]
          const nextDocTags = { ...state.docTags }
          delete nextDocTags[spaceId]
          return {
            spaces: remaining.length > 0 ? remaining : DEFAULT_SPACES,
            tags: state.tags.filter((t) => t.spaceId !== spaceId),
            docTags: nextDocTags,
            ...(wasActive
              ? {
                  activeSpaceId: fallback.id,
                  activeSpace: fallback.name,
                  spaceEpoch: state.spaceEpoch + 1,
                  graphInsights: null
                }
              : {})
          }
        })
        if (wasActive) {
          useGraphStore.getState().reset()
          useBackendState.getState().check()
        }
      },

      addTag: async (name: string, color = '#3b6ce8') => {
        const trimmed = name.trim()
        if (!trimmed) return null
        const created = await createSeshatTag(trimmed, color, get().activeSpaceId)
        const mapped = mapTagDto(created)
        set((state) => ({ tags: [...state.tags, mapped] }))
        return mapped
      },

      updateTag: async (id: string, name: string, color: string) => {
        const updated = await updateSeshatTag(id, {
          name: name.trim() || undefined,
          color
        })
        const mapped = mapTagDto(updated)
        set((state) => ({
          tags: state.tags.map((t) => (t.id === id ? mapped : t))
        }))
      },

      deleteTag: async (id: string) => {
        await deleteSeshatTag(id)
        set((state) => {
          const nextDocTags: Record<string, Record<string, string[]>> = {}
          for (const [sid, docs] of Object.entries(state.docTags)) {
            const nextDocs: Record<string, string[]> = {}
            for (const [docId, tids] of Object.entries(docs)) {
              const filtered = tids.filter((tid) => tid !== id)
              if (filtered.length > 0) nextDocs[docId] = filtered
            }
            if (Object.keys(nextDocs).length > 0) nextDocTags[sid] = nextDocs
          }
          return {
            tags: state.tags.filter((t) => t.id !== id),
            docTags: nextDocTags,
            selectedTagFilter: state.selectedTagFilter === id ? null : state.selectedTagFilter
          }
        })
      },

      setAutoSuggestTags: async (enabled: boolean) => {
        const res = await updateSeshatPreferences(enabled)
        set({ autoSuggestTags: res.auto_suggest_tags })
      },

      setDocumentTags: async (docId: string, tagIds: string[]) => {
        const spaceId = get().activeSpaceId
        const res = await setSeshatDocumentTags(docId, tagIds, spaceId)
        set((state) => {
          const nextDocTags = { ...state.docTags }
          const spaceMap = { ...(nextDocTags[res.space_id] ?? {}) }
          if (res.tag_ids.length > 0) {
            spaceMap[docId] = res.tag_ids
          } else {
            delete spaceMap[docId]
          }
          nextDocTags[res.space_id] = spaceMap
          return {
            docTags: nextDocTags,
            tags: res.tags.map(mapTagDto)
          }
        })
        return res.tag_ids
      },

      suggestTagsForDocument: async (
        docId: string,
        filePath?: string,
        contentSummary?: string
      ) => {
        return suggestSeshatDocumentTags(docId, {
          space_id: get().activeSpaceId,
          file_path: filePath,
          content_summary: contentSummary
        })
      },

      addEntityType: async (name, description, category, color) => {
        const trimmed = name.trim()
        if (!trimmed) return
        const nextList: SeshatEntityTypeDef[] = [
          ...get().entityTypes,
          {
            id: `type-${Date.now()}`,
            name: trimmed,
            description: description.trim(),
            category,
            color
          }
        ]
        const res = await updateSeshatEntityTypes(nextList)
        set({ entityTypes: res.entity_types })
      },

      updateEntityType: async (id, name, description, color) => {
        const nextList = get().entityTypes.map((et) =>
          et.id === id
            ? {
                ...et,
                name: name.trim() || et.name,
                description: description.trim(),
                color
              }
            : et
        )
        const res = await updateSeshatEntityTypes(nextList)
        set({ entityTypes: res.entity_types })
      },

      deleteEntityType: async (id: string) => {
        const current = get().entityTypes
        if (current.length <= 1) return
        const nextList = current.filter((et) => et.id !== id)
        const res = await updateSeshatEntityTypes(nextList)
        set({ entityTypes: res.entity_types })
      },

      selectedQuerySpaces: ['Espacio principal'],
      selectedQueryTags: [],

      toggleQuerySpace: (space: string) =>
        set((state) => {
          const exists = state.selectedQuerySpaces.includes(space)
          if (exists && state.selectedQuerySpaces.length === 1) return state
          return {
            selectedQuerySpaces: exists
              ? state.selectedQuerySpaces.filter((s) => s !== space)
              : [...state.selectedQuerySpaces, space]
          }
        }),

      toggleQueryTag: (tag: string) =>
        set((state) => ({
          selectedQueryTags: state.selectedQueryTags.includes(tag)
            ? state.selectedQueryTags.filter((t) => t !== tag)
            : [...state.selectedQueryTags, tag]
        })),

      hiddenCategories: [],
      graphFocusDepth: 2,
      selectedDocumentFilter: 'all',
      selectedTagFilter: null,
      highlightDuplicates: false,

      toggleCategory: (category) =>
        set((state) => ({
          hiddenCategories: state.hiddenCategories.includes(category)
            ? state.hiddenCategories.filter((c) => c !== category)
            : [...state.hiddenCategories, category]
        })),

      setGraphFocusDepth: (depth) => set({ graphFocusDepth: depth }),
      setSelectedDocumentFilter: (docPath) => set({ selectedDocumentFilter: docPath }),
      setSelectedTagFilter: (tagId) =>
        set((state) => ({
          selectedTagFilter: state.selectedTagFilter === tagId ? null : tagId
        })),
      setHighlightDuplicates: (enabled) => set({ highlightDuplicates: enabled }),
      resetGraphFilters: () =>
        set({
          hiddenCategories: [],
          graphFocusDepth: 2,
          selectedDocumentFilter: 'all',
          selectedTagFilter: null,
          highlightDuplicates: false
        })
    }),
    {
      name: 'seshat-workspace-storage',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        spaces: state.spaces,
        activeSpaceId: state.activeSpaceId,
        activeSpace: state.activeSpace,
        tags: state.tags,
        docTags: state.docTags,
        autoSuggestTags: state.autoSuggestTags,
        entityTypes: state.entityTypes
      })
    }
  )
)

registerSeshatSpaceHeaderProvider(() => useSeshatWorkspaceStoreBase.getState().activeSpaceId)

export const useSeshatWorkspaceStore = createSelectors(useSeshatWorkspaceStoreBase)
