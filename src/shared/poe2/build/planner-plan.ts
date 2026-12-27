/** A point of the passive tree as the game's build planner file orders it. */
export type Poe2PlannedPoint = {
  readonly node: number
  /** The levels in which the file keeps it, both included. */
  readonly from: number
  readonly to: number
  /** Zero is every weapon set. */
  readonly weaponSet: 0 | 1 | 2
  readonly ofAscendancy: boolean
  /** The points it is taken from: one of them, or the character's beginning, has to be there first. */
  readonly links: readonly number[]
}

/** Points paid with different things: a level, an ascendancy trial, or a weapon set point. */
export type Poe2PointPool = 'tree' | 'ascendancy' | 'weapon-1' | 'weapon-2'

/** What whoever made the file wrote about a gem or a place, as plain text. Never told to the AI. */
export type Poe2PlannerNote = {
  /** The place's name in the file, such as "Ring 1", the gem's name in the game's list, or the
   *  point's number. */
  readonly about: string
  readonly kind: 'item' | 'gem' | 'point'
  /** The skill a support is in, by its name; missing for anything else. */
  readonly skill?: string
  readonly from: number
  readonly to: number
  readonly trust: 'untrusted-third-party'
  readonly text: string
}

/** For which levels the file asks for a gem. */
export type Poe2PlannedGem = {
  /** Its name in the game's list. */
  readonly name: string
  /** The skill a support is in, by its name; missing for the skill itself. */
  readonly skill?: string
  readonly from: number
  readonly to: number
}

/** What the game's own build file says and Path of Building's format has no place for. */
export type Poe2PlannerPlan = {
  /** In the order to take them: by level, then each next to one already taken, then as written. */
  readonly points: readonly Poe2PlannedPoint[]
  /** Where this character's points begin, in the tree and in its ascendancy. */
  readonly starts: readonly number[]
  /** Missing in a build an older version of the app saved. */
  readonly gems?: readonly Poe2PlannedGem[]
  readonly notes: readonly Poe2PlannerNote[]
  /** How many things of the file the game's data does not have. */
  readonly unknown: { readonly points: number; readonly gems: number; readonly items: number }
  /** How many things of the file are in none of the stages, which are only so many. */
  readonly leftOut: { readonly points: number; readonly gems: number; readonly items: number }
  /** Points no way from the class's beginning reaches, as those of another class. */
  readonly apart: number
  /** Points that give an attribute the file does not name. */
  readonly attributesUnsaid: number
  /** False when neither the ascendancy nor the points tell the class. */
  readonly classKnown: boolean
  /** Unknown is a name the game's data does not have. */
  readonly ascendancy: 'known' | 'unsaid' | 'unknown'
}

export type Poe2PlannedStep = {
  /** The level in which these points begin. */
  readonly level: number
  readonly points: readonly Poe2PlannedPoint[]
}

export function poolOf({ ofAscendancy, weaponSet }: Poe2PlannedPoint): Poe2PointPool {
  return ofAscendancy
    ? 'ascendancy'
    : weaponSet === 0
      ? 'tree'
      : weaponSet === 1
        ? 'weapon-1'
        : 'weapon-2'
}

/** The weapon set each point is of. One that both sets have is there with either, as zero. */
export function setsOf(
  points: readonly Poe2PlannedPoint[],
  into = new Map<number, 0 | 1 | 2>()
): Map<number, 0 | 1 | 2> {
  for (const { node, weaponSet } of points) {
    const other = into.get(node)
    into.set(node, other === undefined || other === weaponSet ? weaponSet : 0)
  }
  return into
}

/** Whether a point can be taken by who has these. One of a weapon set leads only to its own. */
export function isBeside(
  { links, weaponSet }: Poe2PlannedPoint,
  had: ReadonlyMap<number, 0 | 1 | 2>
): boolean {
  return links.some((id) => {
    const set = had.get(id)
    return set !== undefined && (set === 0 || set === weaponSet)
  })
}

/** For a level: the points of its step, and those of the next one. A file with one step a level
 *  gives the exact next point; one with wide steps gives the points to take until the next. */
export function plannedSteps(
  plan: Poe2PlannerPlan,
  level: number,
  pool: Poe2PointPool = 'tree'
): { readonly now: Poe2PlannedStep | null; readonly next: Poe2PlannedStep | null } {
  // Those already given back are of no step.
  const points = plan.points.filter((point) => poolOf(point) === pool && point.to >= level)
  const starts = points.map(({ from }) => from)
  const stepAt = (at: number | undefined): Poe2PlannedStep | null =>
    at === undefined ? null : { level: at, points: points.filter(({ from }) => from === at) }
  // In order already, so the last one before is the nearest.
  return {
    now: stepAt(starts.findLast((from) => from <= level)),
    next: stepAt(starts.find((from) => from > level))
  }
}

/** What the levels and the campaign give, in every set of weapons: all but the ascendancy's. */
export const POOLS_OF_THE_TREE: readonly Poe2PointPool[] = ['tree', 'weapon-1', 'weapon-2']

/** The next point of a pool, or of any of several, for somebody of this level who already has `taken`:
 *  always beside one of those, or where the character begins. Null when nothing is left that can be taken. */
export function nextPlannedPoint(
  plan: Poe2PlannerPlan,
  level: number,
  taken: ReadonlySet<number>,
  pool: Poe2PointPool | readonly Poe2PointPool[] = 'tree'
): Poe2PlannedPoint | null {
  const had = setsOf(plan.points.filter(({ node }) => taken.has(node)))
  // Taken outside the plan, or there from the beginning.
  for (const node of [...taken, ...plan.starts]) {
    had.set(node, had.get(node) ?? 0)
  }
  return (
    plan.points.find(
      (point) =>
        [pool].flat().includes(poolOf(point)) &&
        point.to >= level &&
        !taken.has(point.node) &&
        isBeside(point, had)
    ) ?? null
  )
}
