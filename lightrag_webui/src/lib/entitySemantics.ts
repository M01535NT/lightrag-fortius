export type SeshatEntityCategory = 'person' | 'concept' | 'clause' | 'norm'

export interface EntitySemanticStyle {
  category: SeshatEntityCategory
  labelKey: string
  fallbackLabel: string
  dotColor: string
  softBg: string
  textColor: string
}

const PERSON_ALIASES = new Set([
  'person',
  'persona',
  'people',
  'human',
  'role',
  'organization',
  'org',
  'company',
  'organización',
  'empresa',
  'cliente',
  'usuario',
  'autor',
  'arrendador',
  'arrendatario',
  'fiador',
  '人物',
  '组织',
  '公司'
])

const CLAUSE_ALIASES = new Set([
  'clause',
  'clausula',
  'cláusula',
  'legalclause',
  'document',
  'documento',
  'content',
  'contenido',
  'article',
  'artículo',
  'articulo',
  'contract',
  'contrato',
  'anexo',
  'section',
  'sección'
])

const NORM_ALIASES = new Set([
  'norm',
  'norma',
  'law',
  'ley',
  'regulation',
  'reglamento',
  'policy',
  'política',
  'politica',
  'code',
  'código',
  'codigo',
  'geo',
  'location',
  'ubicación',
  'lugar',
  'rule',
  'regla',
  '法律',
  '政策'
])

const CATEGORY_META: Record<SeshatEntityCategory, EntitySemanticStyle> = {
  person: {
    category: 'person',
    labelKey: 'seshat.entityTypes.person',
    fallbackLabel: 'Persona',
    dotColor: 'var(--entity-person)',
    softBg: 'var(--entity-person-soft)',
    textColor: 'var(--entity-person)'
  },
  concept: {
    category: 'concept',
    labelKey: 'seshat.entityTypes.concept',
    fallbackLabel: 'Concepto',
    dotColor: 'var(--entity-concept)',
    softBg: 'var(--entity-concept-soft)',
    textColor: 'var(--entity-concept)'
  },
  clause: {
    category: 'clause',
    labelKey: 'seshat.entityTypes.clause',
    fallbackLabel: 'Cláusula',
    dotColor: 'var(--entity-clause)',
    softBg: 'var(--entity-clause-soft)',
    textColor: 'var(--entity-clause)'
  },
  norm: {
    category: 'norm',
    labelKey: 'seshat.entityTypes.norm',
    fallbackLabel: 'Norma',
    dotColor: 'var(--entity-norm)',
    softBg: 'var(--entity-norm-soft)',
    textColor: 'var(--entity-norm)'
  }
}

export function resolveEntityCategory(entityType?: string | null): SeshatEntityCategory {
  if (!entityType) return 'concept'
  const normalized = entityType.trim().toLowerCase()
  if (!normalized) return 'concept'
  if (PERSON_ALIASES.has(normalized)) return 'person'
  if (CLAUSE_ALIASES.has(normalized)) return 'clause'
  if (NORM_ALIASES.has(normalized)) return 'norm'
  return 'concept'
}

export function getEntitySemanticStyle(entityType?: string | null): EntitySemanticStyle {
  return CATEGORY_META[resolveEntityCategory(entityType)]
}

export const SESHAT_ENTITY_LEGEND: EntitySemanticStyle[] = [
  CATEGORY_META.person,
  CATEGORY_META.concept,
  CATEGORY_META.clause,
  CATEGORY_META.norm
]
