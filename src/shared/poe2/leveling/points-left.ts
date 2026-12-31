import { actOf, LAST_LEVEL } from './act-levels'
import { REWARD_NODES } from './campaign-table'
import type { ActPoints } from './guide-acts'
import { costIn, type TreeStage } from './guide-points'
import { ENDGAME_ACT } from './leveling-types'
import { comingLeft, spreadOver, type Step, type Stretch } from './points-coming'
import { purseOf, type BonusesKnown, type PointClues } from './points-purse'

export type PointsLeft = Pick<ActPoints, 'take' | 'back' | 'moves' | 'level'> & {
  /** The game shows all of it done. */
  readonly isSeen: boolean
  /** Another step asks for it, or nobody has to do it any more. */
  readonly isPast: boolean
  /** The person has the points for it at this moment. */
  readonly isNow: boolean
  /** The game shows it is still to do, however old it is. */
  readonly isSure: boolean
  /** The bonus that gives its points, by its id in the table: without it the person has none to spend. */
  readonly lacks?: string
  /** Nobody knows whether the person has it: they do if they took a bonus nobody told of. */
  readonly isMaybe?: true
  /** What is known of the bonuses of the campaign: a no to that point holds until this changes. */
  readonly knows?: string
  /** Points of its tree the person has once it is done. */
  readonly upTo?: number
  /** What of it only the next levels give, and the level that has given all of it. */
  readonly rest?: { readonly take: number; readonly level: number; readonly upTo: number }
}

export type PointsOfPerson = {
  readonly taken: ReadonlySet<number> | null
  readonly level: number | null
  readonly bonuses?: BonusesKnown
  readonly clues?: PointClues
  /** One nobody spends a point of the levels on. */
  readonly isFree?: (point: number) => boolean
}

const NOT_KNOWN: BonusesKnown = { told: new Set(), absent: new Set() }

function stretchesOf(all: readonly ActPoints[]): readonly Stretch[] {
  const steps = all.filter((one): one is Step => one.asks !== undefined)
  const begins = steps.flatMap((one, at) => (at === 0 || one.turn ? [at] : []))
  return begins.map((from, at) => ({
    turn: steps[from]!.turn ? steps[from]! : null,
    steps: steps.slice(from, begins[at + 1])
  }))
}

const sharedWith = (tree: TreeStage, held: ReadonlySet<number>): number =>
  [...held].filter((id) => tree.has.has(id)).length

/** Whether what the person has is more of the one tree than of the other, counting also how much of each
 *  is still missing: points both have say nothing. */
function isCloser(one: TreeStage, other: TreeStage, held: ReadonlySet<number>): boolean {
  const [a, b] = [sharedWith(one, held), sharedWith(other, held)]
  const likeness = (tree: TreeStage, both: number): number =>
    both / Math.max(1, tree.has.size + held.size - both)
  return a > b && likeness(one, a) > likeness(other, b)
}

/** The tree the person is in, with the place of its stretch: the one of the phase of their level, or a later
 *  one they already have more of. One change at a time: a tree of long after may share more with the first
 *  than the next one does. */
function placeOf(
  all: readonly Stretch[],
  held: ReadonlySet<number>,
  level: number | null
): { readonly at: number; readonly tree: TreeStage; readonly next: TreeStage | null } {
  const trees = all.flatMap(({ steps }, at) =>
    [...new Set(steps.map(({ asks }) => asks.tree))].map((tree) => ({ at, tree }))
  )
  // A phase begins before the level that gives all of its first step.
  let place = Math.max(
    0,
    trees.findLastIndex(({ tree }) => tree.level <= (level ?? 0))
  )
  for (;;) {
    const next = trees[place + 1]?.tree
    const known = trees.slice(0, place + 1)
    // Old points that come back later say nothing: who is late has them too.
    const hasNew = [...held].some(
      (id) => next?.has.has(id) && !known.some(({ tree }) => tree.has.has(id))
    )
    if (!next || !hasNew || !isCloser(next, trees[place]!.tree, held)) {
      break
    }
    place += 1
  }
  return { ...trees[place]!, next: trees[place + 1]?.tree ?? null }
}

/** What is still to do of each step of the tree, by the points the game shows: none asks again for what
 *  the person has, for what another one already asks, nor now for what no level gave yet. */
export function pointsLeft(
  all: readonly ActPoints[],
  { taken, level, bonuses = NOT_KNOWN, clues, isFree = () => false }: PointsOfPerson
): ReadonlyMap<ActPoints, PointsLeft> {
  const left = new Map<ActPoints, PointsLeft>()
  const stretches = stretchesOf(all)
  const held = new Set([...(taken ?? [])].filter((id) => !isFree(id) && !REWARD_NODES.has(id)))
  // With none at all the game was not read yet: nobody plays without them.
  if (held.size === 0 || stretches.length === 0) {
    return left
  }
  const heldIn = (tree: TreeStage): number =>
    costIn(
      tree,
      [...held].filter((id) => tree.has.has(id))
    )
  const { at, tree, next } = placeOf(stretches, held, level)
  const now = stretches[at]!
  const { turn } = now
  const ofTree = now.steps.filter(({ asks }) => asks.tree === tree)
  const due = ofTree.filter((one) => level !== null && (one.level ?? Infinity) <= level)
  const old = stretches[at - 1]?.steps.at(-1)?.asks.tree
  const before = new Set(
    stretches.slice(0, at).flatMap(({ steps }) => steps.flatMap(({ asks }) => [...asks.tree.has]))
  )
  const others = [...held].filter((id) => !tree.has.has(id))
  const has = heldIn(tree)
  const missing = costIn(tree, tree.has) - has
  // With nothing to put in their place, what the next tree has stays.
  const extra = others.filter((id) => before.has(id) && (missing > 0 || !next?.has.has(id)))
  const back = old ? costIn(old, extra) : 0
  const spent = has + costIn(old ?? tree, others)
  /** What they can still put in by this level, with all that the change gives back. */
  const purse = purseOf(bonuses, level, spent, clues)
  const mayTake = (by: number): number => Math.max(back, purse.by(by) - spent + back)
  const free = Math.min(missing, level === null ? Infinity : mayTake(level))
  const stay = turn?.turn?.moved.filter((id) => held.has(id)).length ?? 0
  // The game never tells in which set a point is: with the new ones in, these are too.
  const areMoved = back + free === 0 && (turn?.turn?.came.some((id) => held.has(id)) ?? false)
  const moves = areMoved ? 0 : stay

  const isIdle = level !== null && missing > 0 && free + back + moves === 0
  const hoped = Math.min(missing, purse.whole - spent)
  // A bonus that surely lacks says nothing of the others: each one counts by itself.
  const isMaybe = isIdle && purse.most > spent
  const lacks = isIdle && !isMaybe && hoped > 0 ? purse.lacking : undefined
  // Nobody is asked again and again for a point they may not have.
  const knows = isMaybe ? purse.knows : undefined
  const take = lacks !== undefined ? hoped : isMaybe ? 1 : free

  const isMet = ({ asks }: Step): boolean => asks.upTo <= heldIn(asks.tree)
  const last = due.at(-1) ?? ofTree[0]!
  const from = now.steps.indexOf(last)
  /** One step says all there is to do now: the change itself while something of it is left. */
  const host =
    turn && back + moves > 0
      ? turn
      : (now.steps.slice(from).find((one) => one.asks.tree === tree && !isMet(one)) ?? last)
  const doesNow = take + back + moves > 0
  const isSure = back + moves > 0 || (take > 0 && lacks === undefined && !isMaybe)

  stretches.slice(0, at).forEach(({ steps }) =>
    steps.forEach((one) => {
      const isGone = one.turn?.gone.some((id) => held.has(id)) ?? false
      const isSeen = isMet(one) && !isGone
      left.set(one, { ...one, isSeen, isPast: !isSeen, isNow: false, isSure: false })
    })
  )

  let asked = take
  const nextTree = all.find(
    ({ asks, level: when }) =>
      asks !== undefined && asks.tree !== tree && (when ?? 0) > (level ?? LAST_LEVEL)
  )
  const end = nextTree?.level ? nextTree.level - 1 : LAST_LEVEL
  /** What only the next levels give, before the tree of the next stage. */
  const restOf = (upTo: number): PointsLeft['rest'] => {
    if (level === null) {
      return undefined
    }
    const rest = spreadOver(upTo - has - asked, level + 1, end, (when) => mayTake(when) - asked)
    return rest && rest.level <= end ? { ...rest, upTo: has + asked + rest.take } : undefined
  }
  const nextTurn = stretches[at + 1]?.turn
  now.steps.forEach((one, place) => {
    const isDue = place <= from
    const { asks } = one
    if (isDue || one === host) {
      const isHost = one === host && doesNow
      // What is left of all that is due goes with the last one of it.
      const isLast = one === host ? place >= from : place === from
      const later = one.level !== null && level !== null && one.level > level
      const rest = isLast ? restOf(Math.max(asks.upTo, last.asks.upTo)) : undefined
      asked += rest?.take ?? 0
      const told = rest && later && isHost ? { ...rest, level: one.level } : rest
      const isSeen = !isHost && !rest && isMet(one)
      left.set(one, {
        take: isHost ? take : 0,
        back: isHost ? back : 0,
        moves: isHost ? moves : 0,
        level: later ? level : one.level,
        isSeen,
        isPast: !isSeen && !isHost && !rest,
        isNow: isHost,
        isSure: isHost && isSure,
        ...(isHost && { upTo: has + take }),
        ...(isHost && lacks !== undefined && { lacks }),
        ...(isHost && isMaybe && { isMaybe }),
        ...(isHost && knows !== undefined && { knows }),
        ...(told && { rest: told })
      })
      return
    }
    const by = one.level ?? LAST_LEVEL
    const wanted = Math.max(0, asks.upTo - heldIn(asks.tree) - asked)
    const more = level === null ? wanted : Math.min(wanted, Math.max(0, mayTake(by) - asked))
    asked += more
    // In the maps a stage is a goal by itself: what its first level does not give comes after it.
    const following = now.steps[place + 1]
    const rest =
      level !== null && actOf(by) === ENDGAME_ACT && following?.asks.tree !== asks.tree
        ? spreadOver(
            wanted - more,
            by,
            (following?.level ?? nextTurn?.level ?? LAST_LEVEL + 1) - 1,
            (when) => mayTake(when) - asked
          )
        : undefined
    const upTo = heldIn(asks.tree) + asked + (rest?.take ?? 0)
    asked += rest?.take ?? 0
    left.set(one, {
      take: more,
      back: 0,
      moves: 0,
      level: one.level,
      isSeen: wanted === 0 && isMet(one),
      isPast: more === 0 && !rest && !isMet(one),
      isNow: false,
      isSure: false,
      ...(rest && { rest: { ...rest, upTo } })
    })
  })

  const isBack = back > 0
  const afterNow = new Set(isBack ? [...held].filter((id) => !extra.includes(id)) : held)
  comingLeft({
    stretches: stretches.slice(at + 1),
    before: new Set([...before, ...now.steps.flatMap(({ asks }) => [...asks.tree.has])]),
    tree: now.steps.at(-1)!.asks.tree,
    held: afterNow,
    asked,
    level,
    most: (when) => purse.by(when) - spent + back
  }).forEach((one, step) => left.set(step, one))
  return left
}
