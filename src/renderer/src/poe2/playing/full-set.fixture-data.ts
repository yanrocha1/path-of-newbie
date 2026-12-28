// An invented person of level 83 whose second set of weapons has two points of the stage before in the way.
import type { Poe2Build } from '../../../../shared/poe2/build'
import { summariseBuild } from '../../../../shared/poe2/build/build-summary'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import type { Poe2LiveCharacter } from '../../../../shared/poe2/live'
import type { SaidRooms, WeaponSet } from '../../../../shared/poe2/live/said-rooms'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { useBuild } from '../build/current-build'
import { useLive } from './live-character'
import { prepare, type Story } from './pretend-app.fixture-data'
import { PRETEND_BUILD } from './pretend-build.fixture-data'
import { pretendAlso } from './pretend-main.fixture-data'
import { grown, START } from './weapon-sets.fixture-data'

function fullSet(tree: Poe2CompactTree): {
  build: Poe2Build
  /** What the first stage asks for, all of it put before level 80. */
  old: readonly number[]
  taken: readonly number[]
} {
  const used = new Set([START])
  const grow = (
    from: readonly number[],
    count: number,
    toward: readonly [number, number]
  ): readonly number[] => {
    const all = grown(tree, from, used, count, toward)
    all.forEach((id) => used.add(id))
    return all
  }
  const common = grow([START], 80, [900, -5200])
  const held = [START, ...common]
  const one = grow(held, 17, [-4200, -6200])
  const two = grow(held, 15, [5200, -4600])
  const toOne = grow(held, 5, [900, -2200])
  const newOne = grow([...held, ...one], 2, [-5200, -9000])
  const oldTwo = grow([...held, ...two], 1, [7400, -3600])
  const toCommon = grow(held, 1, [5200, -2600])
  const newTwo = grow([...held, ...two], 9, [7400, -6800])
  const newCommon = grow(held, 4, [900, -9200])
  const stage = (
    title: string,
    every: readonly number[],
    first: readonly number[],
    second: readonly number[]
  ) => ({
    ...PRETEND_BUILD.sets.trees[0]!,
    title,
    treeVersion: '1_0' as const,
    nodes: [START, ...every, ...first, ...second],
    weaponSet1Nodes: [...first],
    weaponSet2Nodes: [...second],
    attributeOverrides: { str: [], dex: [], int: [] }
  })
  const old = [...common, ...toOne, ...one, ...two, ...oldTwo, ...toCommon]
  return {
    build: {
      ...PRETEND_BUILD,
      source: { ...PRETEND_BUILD.source, importedAt: 'invented-full-set' },
      sets: {
        ...PRETEND_BUILD.sets,
        skills: PRETEND_BUILD.sets.skills.slice(1, 2),
        trees: [
          stage('Level 65-80', [...common, ...toOne], one, [...two, ...oldTwo, ...toCommon]),
          stage(
            'Level 80-100',
            [...common, ...newCommon, ...toCommon],
            [...one, ...toOne, ...newOne],
            [...two, ...newTwo]
          )
        ].map((spec, at) => ({ ...spec, index: at + 1 })),
        activeTreeIndex: 2
      }
    },
    old,
    taken: [...old, ...newCommon.slice(0, 2), ...newTwo.slice(0, 2)]
  }
}

/** `rooms`: what they read in the game of each set. */
export async function showFullSet(
  story: Story,
  rooms?: SaidRooms,
  /** At 80 they have more points than the levels give. */
  level = 83
): Promise<void> {
  prepare({ card: null, tab: 'playing', ...story })
  const tree = (await import('../../../../../resources/poe2-trees/1_0.json'))
    .default as unknown as Poe2CompactTree
  const { build, old, taken } = fullSet(tree)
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
  const game: Poe2LiveCharacter = {
    level,
    taken,
    source: 'game-log',
    at: '2026-01-01T00:00:00Z',
    setPlaces: 24,
    enteredAt: Object.fromEntries(taken.map((id) => [id, old.includes(id) ? 70 : 82])),
    ...(rooms && { rooms })
  }
  useLive.setState({ game })
  pretendAlso({
    poe2Live: {
      sayRoom: async ({ set, open }: { set: WeaponSet; open: number | null }) => {
        const { [set]: _, ...others } = useLive.getState().game?.rooms ?? {}
        const next = open === null ? others : { ...others, [set]: { open, put: [], back: [] } }
        // After what main answers, which here tells of nobody.
        setTimeout(() => useLive.setState({ game: { ...game, rooms: next } }))
        return window.api.poe2Live.get()
      }
    }
  })
}
