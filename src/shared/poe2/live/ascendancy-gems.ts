import type { Poe2Build } from '../build/build-types'
import { phasesOf } from '../build/phases'
import { skillFacts } from '../gem-order/gem-facts'
import { pointsGiving } from '../gem-order/gem-asks'
import { CAMPAIGN } from '../leveling/campaign-table'
import { isChosenInside, isFreePoint } from './free-ascendancy-points'
import type { GemLevels } from './level-news'

export type GivenByTrial = {
  /** Which points of the ascendancy bring it: 2 for the first time, then 4, 6 and 8. */
  readonly upTo: number
  readonly level: number
  /** The points that give it. */
  readonly points: readonly number[]
}

const POINTS_EACH = 2
const LAST = CAMPAIGN.ascensions.at(-1)?.upTo ?? 8

const trialOf = (place: number): number =>
  Math.min(LAST, Math.ceil(place / POINTS_EACH) * POINTS_EACH)

/** The place of a point in the order of a planner's file, as every screen takes it. */
function placeInPlan({ source, sets }: Poe2Build, id: number): number | null {
  const { points } = source.kind === 'planner' ? source.plan : { points: [] }
  const own = points.find(({ node }) => node === id)
  const version = sets.trees.at(-1)?.treeVersion ?? ''
  const paid = points.filter(
    ({ node, ofAscendancy, from, to }) =>
      ofAscendancy &&
      own !== undefined &&
      from <= own.from &&
      to >= own.from &&
      !isFreePoint(node, version) &&
      !isChosenInside(node, version)
  )
  const at = paid.findIndex(({ node }) => node === id)
  return at === -1 ? null : at + 1
}

/** When the ascendancy gives this gem, which nobody cuts: null for any other. */
export function givenByTrial(build: Poe2Build, gem: string): GivenByTrial | null {
  if (skillFacts(gem)?.source !== 'ascendancy') {
    return null
  }
  const trees = build.sets.trees.map((tree) => ({ tree, level: levelOfTree(build, tree.index) }))
  const found = pointsGiving(gem).flatMap(([id, cost]) => {
    const has = trees.filter(({ tree }) => tree.nodes.includes(id)).map(({ level }) => level)
    return has.length > 0 ? [{ id, cost, from: Math.min(...has) }] : []
  })
  const first = found.map(({ id, cost, from }) => {
    const place = Math.max(cost, placeInPlan(build, id) ?? 0, 1)
    const upTo = trialOf(place)
    return { upTo, level: Math.max(from, levelOfTrial(upTo)) }
  })
  // The file may name the gem and not the points that lead to it.
  const costs = pointsGiving(gem).map(([, cost]) => cost)
  const least = trialOf(costs.length > 0 ? Math.max(1, Math.min(...costs)) : 1)
  const [soonest = { upTo: least, level: levelOfTrial(least) }] = first.toSorted(
    (a, b) => a.level - b.level || a.upTo - b.upTo
  )
  const points = found.length > 0 ? found.map(({ id }) => id) : pointsGiving(gem).map(([id]) => id)
  return { ...soonest, points }
}

/** With no phases nobody says it: the trial alone does. */
function levelOfTree(build: Poe2Build, index: number): number {
  const levels = phasesOf(build)
    .filter(({ selection }) => selection.treeIndex === index)
    .map(({ level }) => level ?? 1)
  return levels.length > 0 ? Math.min(...levels) : 1
}

function levelOfTrial(upTo: number): number {
  const trial = CAMPAIGN.ascensions.find((one) => one.upTo === upTo)
  return trial?.level ?? CAMPAIGN.acts.find(({ id }) => id === trial?.act)?.from ?? 1
}

const read = new WeakMap<Poe2Build, Map<string, GivenByTrial | null>>()

/** The same list, in which a gem of the ascendancy waits for the trial that gives it. */
export function withTrials(build: Poe2Build, gems: GemLevels): GemLevels {
  const known = read.get(build) ?? new Map<string, GivenByTrial | null>()
  read.set(build, known)
  return {
    ...gems,
    usableFrom: (gem) => {
      const given = known.has(gem.name) ? known.get(gem.name) : givenByTrial(build, gem.name)
      known.set(gem.name, given ?? null)
      return given ? given.level : gems.usableFrom(gem)
    }
  }
}
