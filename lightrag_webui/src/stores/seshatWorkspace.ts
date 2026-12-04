import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { createSelectors } from '@/lib/utils'
import type { SeshatEntityCategory } from '@/lib/entitySemantics'

export interface SeshatSpace {
  id: string
  name: string
  access: string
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
  autoSuggestTags: boolean
  entityTypes: SeshatEntityTypeDef[]

  // Cross-view handoff
  pendingAskPrompt: string | null
  setPendingAskPrompt: (prompt: string | null) => void

  // Space actions
  setActiveSpace: (spaceOrId: string) => void
  addSpace: (name: string, access?: string) => void

  // Tag actions
  addTag: (name: string, color?: string) => void
  updateTag: (id: string, name: string, color: string) => void
  deleteTag: (id: string) => void
  setAutoSuggestTags: (enabled: boolean) => void

  // Entity type actions
  addEntityType: (name: string, description: string, category: SeshatEntityCategory, color: string) => void
  updateEntityType: (id: string, name: string, description: string, color: string) => void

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

const useSeshatWorkspaceStoreBase = create<SeshatWorkspaceState>()(
  persist(
    (set) => ({
      spaces: DEFAULT_SPACES,
      activeSpaceId: 'default',
      activeSpace: 'Espacio principal',
      tags: DEFAULT_TAGS,
      autoSuggestTags: true,
      entityTypes: DEFAULT_ENTITY_TYPES,

      pendingAskPrompt: null,
      setPendingAskPrompt: (prompt) => set({ pendingAskPrompt: prompt }),

      setActiveSpace: (spaceOrId: string) =>
        set((state) => {
          const found = state.spaces.find(
            (s) => s.id === spaceOrId || s.name === spaceOrId
          )
          const nextName = found ? found.name : spaceOrId
          const nextId = found ? found.id : state.activeSpaceId
          return {
            activeSpaceId: nextId,
            activeSpace: nextName,
            selectedQuerySpaces:
              state.selectedQuerySpaces.length <= 1 ? [nextName] : state.selectedQuerySpaces
          }
        }),

      addSpace: (name: string, access = 'Equipo') =>
        set((state) => {
          const trimmed = name.trim()
          if (!trimmed) return state
          const id = `space-${Date.now()}`
          const next: SeshatSpace = { id, name: trimmed, access }
          return {
            spaces: [...state.spaces, next],
            activeSpaceId: id,
            activeSpace: trimmed
          }
        }),

      addTag: (name: string, color = '#3b4be8') =>
        set((state) => {
          const trimmed = name.trim()
          if (!trimmed) return state
          const next: SeshatTag = {
            id: `tag-${Date.now()}`,
            name: trimmed,
            color,
            spaceId: state.activeSpaceId,
            docCount: 0
          }
          return { tags: [...state.tags, next] }
        }),

      updateTag: (id: string, name: string, color: string) =>
        set((state) => ({
          tags: state.tags.map((t) =>
            t.id === id ? { ...t, name: name.trim() || t.name, color } : t
          )
        })),

      deleteTag: (id: string) =>
        set((state) => ({
          tags: state.tags.filter((t) => t.id !== id),
          selectedTagFilter: state.selectedTagFilter === id ? null : state.selectedTagFilter
        })),

      setAutoSuggestTags: (enabled: boolean) => set({ autoSuggestTags: enabled }),

      addEntityType: (name, description, category, color) =>
        set((state) => {
          const trimmed = name.trim()
          if (!trimmed) return state
          return {
            entityTypes: [
              ...state.entityTypes,
              {
                id: `type-${Date.now()}`,
                name: trimmed,
                description: description.trim(),
                category,
                color
              }
            ]
          }
        }),

      updateEntityType: (id, name, description, color) =>
        set((state) => ({
          entityTypes: state.entityTypes.map((et) =>
            et.id === id
              ? { ...et, name: name.trim() || et.name, description: description.trim(), color }
              : et
          )
        })),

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
        autoSuggestTags: state.autoSuggestTags,
        entityTypes: state.entityTypes
      })
    }
  )
)

export const useSeshatWorkspaceStore = createSelectors(useSeshatWorkspaceStoreBase)
