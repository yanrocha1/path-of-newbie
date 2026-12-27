import { readFile } from 'node:fs/promises'
import { isPoe2TreeVersion, type Poe2TreeVersion } from '../../../shared/poe2/build'
import { REWARD_NODES } from '../../../shared/poe2/leveling/campaign-table'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import { getCompactTreeJsonPath } from './pob-engine-paths'

/** The bonuses of the campaign are named after its bosses and places, and cost no point: with them in,
 *  a file that marks them would count more points and ask the person to spend one there. */
const withoutRewards = (tree: Poe2CompactTree): Poe2CompactTree => ({
  ...tree,
  nodes: Object.fromEntries(
    Object.entries(tree.nodes).filter(([id]) => !REWARD_NODES.has(Number(id)))
  )
})

/** Reads the bundled passive trees, each file once. */
export class CompactTreeReader {
  private readonly cache = new Map<Poe2TreeVersion, Poe2CompactTree>()
  private readonly treesDir: string

  constructor(treesDir: string) {
    this.treesDir = treesDir
  }

  async read(version: Poe2TreeVersion): Promise<Poe2CompactTree | null> {
    if (!isPoe2TreeVersion(version)) {
      return null
    }
    const cached = this.cache.get(version)
    if (cached) {
      return cached
    }
    try {
      const filePath = getCompactTreeJsonPath(version, this.treesDir)
      const parsed = JSON.parse(await readFile(filePath, 'utf8')) as Poe2CompactTree
      if (parsed && parsed.schemaVersion === 1 && parsed.version === version) {
        const tree = withoutRewards(parsed)
        this.cache.set(version, tree)
        return tree
      }
      return null
    } catch {
      return null
    }
  }
}
