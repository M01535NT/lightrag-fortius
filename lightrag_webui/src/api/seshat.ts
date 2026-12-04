import { axiosInstance } from '@/api/lightrag'
import type { SeshatEntityCategory } from '@/lib/entitySemantics'

export interface SeshatSpaceDTO {
  id: string
  name: string
  access: string
  workspace?: string
  is_backend_default?: boolean
}

export interface SeshatTagDTO {
  id: string
  name: string
  color: string
  space_id: string
  doc_count: number
}

export interface SeshatEntityTypeDTO {
  id: string
  name: string
  description: string
  category: SeshatEntityCategory
  color: string
}

export interface SeshatBootstrapResponse {
  spaces: SeshatSpaceDTO[]
  tags: SeshatTagDTO[]
  doc_tags: Record<string, Record<string, string[]>>
  auto_suggest_tags: boolean
  entity_types: SeshatEntityTypeDTO[]
}

export interface SeshatSearchEntityHit {
  name: string
  entity_type: string
  description: string
  relation_count: number
  space_id: string
  space_name: string
  file_paths: string[]
}

export interface SeshatSearchRelationHit {
  source: string
  target: string
  keywords: string
  description: string
  space_id: string
  space_name: string
}

export interface SeshatSearchChunkHit {
  chunk_id: string
  full_doc_id: string
  file_name: string
  file_path: string
  snippet: string
  space_id: string
  space_name: string
}

export interface SeshatSearchResponse {
  query: string
  scope: string
  entities: SeshatSearchEntityHit[]
  relations: SeshatSearchRelationHit[]
  chunks: SeshatSearchChunkHit[]
  counts: {
    entities: number
    relations: number
    chunks: number
  }
  chunks_supported: boolean
}

export interface SeshatDuplicateCandidateDTO {
  source: string
  target: string
  source_id: string
  target_id: string
  source_type: string
  target_type: string
  score: number
  reason: string
}

export interface SeshatGraphInsightsResponse {
  space_id: string
  total_nodes: number
  total_edges: number
  connected_components: number
  isolated_nodes: number
  avg_degree: number
  type_distribution: { type: string; count: number }[]
  top_entities: { id: string; name: string; entity_type: string; degree: number }[]
  duplicate_candidates: SeshatDuplicateCandidateDTO[]
  suggested_entity_types: { name: string; count: number }[]
  tag_file_paths?: Record<string, string[]>
}

export interface SeshatSuggestTagsResponse {
  doc_id: string
  space_id: string
  matched_tag_ids: string[]
  suggested_new_tags: string[]
}

export interface SeshatReindexResponse {
  status: string
  mode: 'force_all' | 'failed_and_pending'
  space_id: string
  message: string
}

export const getSeshatBootstrap = async (): Promise<SeshatBootstrapResponse> => {
  const res = await axiosInstance.get<SeshatBootstrapResponse>('/seshat/bootstrap')
  return res.data
}

export const createSeshatSpace = async (
  name: string,
  access = 'Equipo'
): Promise<SeshatSpaceDTO> => {
  const res = await axiosInstance.post<SeshatSpaceDTO>('/seshat/spaces', { name, access })
  return res.data
}

export const updateSeshatSpace = async (
  spaceId: string,
  payload: { name?: string; access?: string }
): Promise<SeshatSpaceDTO> => {
  const res = await axiosInstance.patch<SeshatSpaceDTO>(
    `/seshat/spaces/${encodeURIComponent(spaceId)}`,
    payload
  )
  return res.data
}

export const deleteSeshatSpace = async (spaceId: string): Promise<void> => {
  await axiosInstance.delete(`/seshat/spaces/${encodeURIComponent(spaceId)}`)
}

export const createSeshatTag = async (
  name: string,
  color: string,
  spaceId?: string
): Promise<SeshatTagDTO> => {
  const res = await axiosInstance.post<SeshatTagDTO>('/seshat/tags', {
    name,
    color,
    space_id: spaceId
  })
  return res.data
}

export const updateSeshatTag = async (
  tagId: string,
  payload: { name?: string; color?: string }
): Promise<SeshatTagDTO> => {
  const res = await axiosInstance.patch<SeshatTagDTO>(
    `/seshat/tags/${encodeURIComponent(tagId)}`,
    payload
  )
  return res.data
}

export const deleteSeshatTag = async (tagId: string): Promise<void> => {
  await axiosInstance.delete(`/seshat/tags/${encodeURIComponent(tagId)}`)
}

export const updateSeshatPreferences = async (
  autoSuggestTags: boolean
): Promise<{ auto_suggest_tags: boolean }> => {
  const res = await axiosInstance.put<{ auto_suggest_tags: boolean }>('/seshat/preferences', {
    auto_suggest_tags: autoSuggestTags
  })
  return res.data
}

export const setSeshatDocumentTags = async (
  docId: string,
  tagIds: string[],
  spaceId?: string
): Promise<{ doc_id: string; space_id: string; tag_ids: string[]; tags: SeshatTagDTO[] }> => {
  const res = await axiosInstance.put(
    `/seshat/documents/${encodeURIComponent(docId)}/tags`,
    { tag_ids: tagIds, space_id: spaceId }
  )
  return res.data
}

export const suggestSeshatDocumentTags = async (
  docId: string,
  payload?: { space_id?: string; file_path?: string; content_summary?: string }
): Promise<SeshatSuggestTagsResponse> => {
  const res = await axiosInstance.post<SeshatSuggestTagsResponse>(
    `/seshat/documents/${encodeURIComponent(docId)}/suggest-tags`,
    payload ?? {}
  )
  return res.data
}

export const updateSeshatEntityTypes = async (
  entityTypes: SeshatEntityTypeDTO[]
): Promise<{ entity_types: SeshatEntityTypeDTO[]; guidance_applied: boolean }> => {
  const res = await axiosInstance.put('/seshat/entity-types', {
    entity_types: entityTypes
  })
  return res.data
}

export const searchSeshat = async (
  params: {
    q: string
    space?: string
    tag?: string
    kind?: 'all' | 'entities' | 'relations' | 'chunks'
    limit?: number
  },
  signal?: AbortSignal
): Promise<SeshatSearchResponse> => {
  const res = await axiosInstance.get<SeshatSearchResponse>('/seshat/search', {
    params,
    signal
  })
  return res.data
}

export const getSeshatGraphInsights = async (
  signal?: AbortSignal
): Promise<SeshatGraphInsightsResponse> => {
  const res = await axiosInstance.get<SeshatGraphInsightsResponse>('/seshat/graph/insights', {
    signal
  })
  return res.data
}

export const triggerSeshatReindex = async (
  forceAll = false
): Promise<SeshatReindexResponse> => {
  const res = await axiosInstance.post<SeshatReindexResponse>('/seshat/reindex', {
    force_all: forceAll
  })
  return res.data
}
