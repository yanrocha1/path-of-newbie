/** Compact passive skill tree data for drawing (data only, zero art). */
export type Poe2TreeNodeKind =
  | 'small'
  | 'notable'
  | 'keystone'
  | 'jewel'
  | 'class-start'
  | 'ascendancy-start'
  | 'mastery'

export type Poe2TreeNode = {
  readonly id: number
  readonly x: number
  readonly y: number
  readonly kind: Poe2TreeNodeKind
  readonly name: string
  readonly stats: readonly string[]
  readonly edges: readonly number[]
  readonly ascendancy?: string
}

export type Poe2TreeBounds = {
  readonly minX: number
  readonly minY: number
  readonly maxX: number
  readonly maxY: number
}

export type Poe2CompactTree = {
  readonly schemaVersion: 1
  readonly version: string
  readonly source: string
  readonly bounds: Poe2TreeBounds
  readonly nodes: Readonly<Record<string, Poe2TreeNode>>
}

export type Poe2AllocatedEdge = readonly [number, number]

export type Poe2AllocatedSubgraph = {
  readonly nodes: readonly Poe2TreeNode[]
  readonly missingIds: readonly number[]
  readonly edges: readonly Poe2AllocatedEdge[]
}

/** Extracts the allocated nodes and undirected edges between them for drawing/verification. */
export function extractAllocatedSubgraph(
  tree: Poe2CompactTree,
  allocatedIds: readonly number[]
): Poe2AllocatedSubgraph {
  const unique = [...new Set(allocatedIds)]
  const presentSet = new Set<number>()
  const nodes: Poe2TreeNode[] = []
  const missingIds: number[] = []

  for (const id of unique) {
    const node = tree.nodes[String(id)]
    if (node) {
      presentSet.add(id)
      nodes.push(node)
    } else {
      missingIds.push(id)
    }
  }

  const edgeKeys = new Set<string>()
  const edges: Poe2AllocatedEdge[] = []
  for (const node of nodes) {
    for (const neighbor of node.edges) {
      if (!presentSet.has(neighbor)) {
        continue
      }
      const a = node.id < neighbor ? node.id : neighbor
      const b = node.id < neighbor ? neighbor : node.id
      const key = `${a}:${b}`
      if (!edgeKeys.has(key)) {
        edgeKeys.add(key)
        edges.push([a, b])
      }
    }
  }

  return { nodes, missingIds, edges }
}
