// An invented build with points of each set of weapons, and an invented person of level 42 on its way.
import type { Poe2Build } from '../../../../shared/poe2/build'
import { summariseBuild } from '../../../../shared/poe2/build/build-summary'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { useBuild } from '../build/current-build'
import { markByHand } from './live-character'
import { prepare, type Story } from './pretend-app.fixture-data'
import { PRETEND_BUILD } from './pretend-build.fixture-data'
import { pretendAlso } from './pretend-main.fixture-data'

export const START = 54447
const OWNER = 'invented-sets'

/** So many points from those already there, from one named point to the next, without the ones in use. */
export function grown(
  tree: Poe2CompactTree,
  from: readonly number[],
  used: ReadonlySet<number>,
  count: number,
  toward: readonly [number, number]
): readonly number[] {
  const all: number[] = []
  while (all.length < count) {
    const before = new Map<number, number>([...from, ...all].map((id) => [id, 0]))
    const line = [...before.keys()]
    const found: { way: number[]; far: number }[] = []
    for (const id of line) {
      for (const next of tree.nodes[String(id)]?.edges ?? []) {
        const node = tree.nodes[String(next)]
        const isFree = node?.kind === 'small' || node?.kind === 'notable'
        if (!isFree || node.ascendancy || used.has(next) || before.has(next)) {
          continue
        }
        before.set(next, id)
        line.push(next)
        if (node.kind === 'notable' && found.length < 8) {
          const way = [next]
          for (let at = before.get(next)!; at !== 0 && !from.includes(at) && !all.includes(at);) {
            way.unshift(at)
            at = before.get(at)!
          }
          found.push({ way, far: Math.hypot(node.x - toward[0], node.y - toward[1]) })
        }
      }
    }
    all.push(...(found.sort((a, b) => a.far - b.far)[0]?.way ?? [0]))
  }
  return all.slice(0, count)
}

function withSets(
  tree: Poe2CompactTree,
  commons: number
): { build: Poe2Build; taken: readonly number[] } {
  const common = grown(tree, [START], new Set([START]), 49, [900, -5200])
  const held = [START, ...common.slice(0, 42)]
  const used = new Set([START, ...common])
  const one = grown(tree, held, used, 17, [-3200, -5200])
  const two = grown(tree, held, new Set([...used, ...one]), 17, [3800, -3600])
  const spec = {
    ...PRETEND_BUILD.sets.trees[0]!,
    title: 'Level 1-65',
    treeVersion: '1_0' as const,
    nodes: [START, ...common, ...one, ...two],
    weaponSet1Nodes: one,
    weaponSet2Nodes: two,
    attributeOverrides: { str: [], dex: [], int: [] }
  }
  return {
    build: {
      ...PRETEND_BUILD,
      source: { ...PRETEND_BUILD.source, importedAt: OWNER },
      sets: {
        ...PRETEND_BUILD.sets,
        skills: PRETEND_BUILD.sets.skills.slice(1, 2),
        trees: [spec],
        activeTreeIndex: 1
      }
    },
    taken: [...held, ...common.slice(42, commons), ...one.slice(0, 11), ...two.slice(0, 11)]
  }
}

/** They put every point but those of the two sets in common ones: as many as their level. */
export async function showSets(story: Story): Promise<void> {
  const level = story.level ?? 42
  prepare({ card: null, ...story })
  const tree = (await import('../../../../../resources/poe2-trees/1_0.json'))
    .default as unknown as Poe2CompactTree
  const { build, taken } = withSets(tree, level)
  pretendAlso({
    poe2Build: { getCurrent: async () => build },
    poe2Engine: { getTreeData: async () => tree }
  })
  useBuild.setState({
    build,
    told: summariseBuild(build),
    selection: savedSelection(build),
    loaded: true
  })
  markByHand(OWNER, { level: level, taken })
}
