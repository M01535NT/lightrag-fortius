import { create } from 'zustand'
import { createSelectors } from '@/lib/utils'

interface SeshatWorkspaceState {
  activeSpace: string
  selectedQuerySpaces: string[]
  selectedQueryTags: string[]
  setActiveSpace: (space: string) => void
  toggleQuerySpace: (space: string) => void
  toggleQueryTag: (tag: string) => void
}

const useSeshatWorkspaceStoreBase = create<SeshatWorkspaceState>((set) => ({
  activeSpace: 'Espacio principal',
  selectedQuerySpaces: ['Espacio principal'],
  selectedQueryTags: [],

  setActiveSpace: (space: string) =>
    set((state) => ({
      activeSpace: space,
      selectedQuerySpaces: state.selectedQuerySpaces.length <= 1 ? [space] : state.selectedQuerySpaces
    })),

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
    }))
}))

export const useSeshatWorkspaceStore = createSelectors(useSeshatWorkspaceStoreBase)
