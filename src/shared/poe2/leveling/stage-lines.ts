import type { Poe2Build } from '../build'
import { treeIn } from '../build/build-view'
import type { BuildPhase } from '../build/phases'
import { pointsOf } from '../live/way-ahead'
import type { Poe2CompactTree } from '../tree'
import { CAMPAIGN, REWARD_NODES } from './campaign-table'

type Stage = Pick<BuildPhase, 'selection'> & { readonly level: number }

const stageAt = (some: readonly Stage[], level: number): Stage | undefined =>
  some.findLast((one) => one.level <= level) ?? some[0]

/** What the points and the jewels of the guide say by a level; null when nobody can read the points. */
export function spiritLinesBy(
  build: Poe2Build,
  tree: Poe2CompactTree | null,
  by: { readonly trees: readonly Stage[]; readonly items: readonly Stage[] }
): (level: number) => readonly string[] | null {
  const firstTrial = CAMPAIGN.ascensions[0]?.level ?? 1
  return (level) => {
    if (!tree) {
      return null
    }
    const [ofTree, ofItems] = [stageAt(by.trees, level), stageAt(by.items, level)]
    const spec = ofTree && treeIn(build, ofTree.selection.treeIndex)
    const jewels =
      build.sets.items.find(({ id }) => id === ofItems?.selection.itemSetId)?.jewelSockets ?? {}
    // What the campaign gives is counted apart.
    const points = [...(spec ? pointsOf(spec) : [])].filter((id) => !REWARD_NODES.has(id))
    return [
      ...points.flatMap((id) => {
        const node = tree.nodes[String(id)]
        return !node || (node.ascendancy && level < firstTrial) ? [] : (node.stats ?? [])
      }),
      ...Object.values(jewels).flatMap(({ lines }) => lines)
    ]
  }
}
