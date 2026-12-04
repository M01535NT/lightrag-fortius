import type { RawNodeType } from '@/stores/graph'

const normalizeForDup = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

function boundedLevenshtein(a: string, b: string, maxDist = 2): number {
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]
    dp[0] = i
    let rowMin = dp[0]
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j]
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1])
      }
      prev = temp
      if (dp[j] < rowMin) rowMin = dp[j]
    }
    if (rowMin > maxDist) return maxDist + 1
  }
  return dp[b.length]
}

export interface DuplicateScanResult {
  nodeIds: Set<string>
  pairs: [string, string][]
}

/**
 * Finds near-duplicate entity names (normalized exact match or edit distance <= 2
 * on names >= 5 chars). Capped at 600 nodes to stay sub-5ms on the UI thread.
 */
export function findPotentialDuplicateNodes(nodes: RawNodeType[]): DuplicateScanResult {
  const nodeIds = new Set<string>()
  const pairs: [string, string][] = []
  const sample = nodes.slice(0, 600)

  const entries = sample.map((node) => {
    const label = String(node.properties?.entity_id || node.labels?.[0] || node.id)
    return {
      id: node.id,
      label,
      norm: normalizeForDup(label)
    }
  })

  for (let i = 0; i < entries.length; i++) {
    const a = entries[i]
    if (a.norm.length < 4) continue
    for (let j = i + 1; j < entries.length; j++) {
      const b = entries[j]
      if (b.norm.length < 4) continue
      if (a.norm === b.norm || (a.norm.length >= 5 && b.norm.length >= 5 && boundedLevenshtein(a.norm, b.norm, 2) <= 2)) {
        nodeIds.add(a.id)
        nodeIds.add(b.id)
        if (pairs.length < 25) {
          pairs.push([a.label, b.label])
        }
      }
    }
  }

  return { nodeIds, pairs }
}
