import { classNameId } from '../../../../shared/poe2/class-names'
import { baseClassOf } from '../../../../shared/poe2/live/game-class-names'
import type { PlanAhead } from '../../../../shared/poe2/live/next-point'
import { countMissing, pointsHeld, wayTo, type Goal } from '../../../../shared/poe2/live/way-ahead'
import type { Placed, SetId } from '../../../../shared/poe2/live/weapon-sets'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { artName } from '../art/class-art'
import type { TreeArt } from '../art/game-art/tree-art'
import { drawnScene } from './build-scene'
import type { TreePoint, TreeScene } from './tree-scene'
import type { Trials } from './trials'

export type LiveTree = {
  readonly scene: TreeScene
  /** What the person spent, without the ascendancy's. */
  readonly points: number
  readonly ascendancy: number
  /** The next point of the stage they are walking to, which may not be the one on the screen, and the
   *  named point it leads to. */
  readonly next: {
    readonly point: TreePoint
    readonly to: TreePoint | null
    readonly phase: Goal['phase']
    /** Only of a build with points of one set of weapons. */
    readonly step?: {
      readonly set: SetId
      readonly also: { readonly point: TreePoint; readonly set: 1 | 2 } | null
      readonly isPaid?: true
    }
  } | null
  /** Only of a build that says the order of its points. */
  readonly ahead: PlanAhead | null
  /** The stage on the screen. Null without a build to walk to. */
  readonly target: {
    /** Without the ascendancy's, as the Playing tab counts them. */
    readonly missing: number
    readonly missingInAscendancy: number
    /** What the person has and no stage of the build does. */
    readonly outside: number
    /** The build is of a class that begins in another place. */
    readonly isOtherClass: boolean
  } | null
}

/** Only for the eyes: the names the person reads, the game's drawings and the attributes chosen. */
export type LiveLook = {
  readonly shown?: Poe2CompactTree
  readonly art?: TreeArt | null
  readonly chosen?: ReadonlyMap<number, TreePoint['attribute']>
  /** Theirs, to give back. */
  readonly leaving?: ReadonlySet<number>
  readonly trials?: Trials
  /** The person's own jewels, by socket: the names their drawing goes by. */
  readonly own?: ReadonlyMap<number, readonly string[]>
  /** Of a build with points of one set of weapons: where each one goes, what they cost in points of the
   *  levels, and how many are missing of the stage on the screen. */
  readonly sets?: { readonly of: Placed; readonly points: number; readonly missing: number }
}

/** Two classes begin in the same place, and the data has only one of their names there. */
function namedFor(tree: Poe2CompactTree, start: number | undefined, name: string): Poe2CompactTree {
  const node = tree.nodes[String(start)]
  return node ? { ...tree, nodes: { ...tree.nodes, [String(start)]: { ...node, name } } } : tree
}

/** The character as the game tells it, and the way from there to the stage of the build. */
export function liveTree(
  tree: Poe2CompactTree,
  taken: readonly number[],
  className: string | null,
  wanted: ReadonlySet<number> | null,
  goal: Goal | null = null,
  { shown = tree, art = null, chosen = new Map(), leaving, trials, sets, own }: LiveLook = {},
  /** With the points the person says the game did not tell: counted, and not drawn as theirs. */
  counted: readonly number[] = taken
): LiveTree {
  const ownClass = classNameId(className)
  const who = { taken, className: ownClass }
  const { spent, starts, has, inAscendancy } = pointsHeld(tree, who)
  const way = wanted && wayTo(tree, who, wanted)
  const missing = way?.missing ?? new Set<number>()
  const supposed = new Set(counted)
  const { left, inAscendancy: missingInAscendancy } = countMissing(
    tree,
    [...missing].filter((id) => !supposed.has(id))
  )
  const next = goal?.next ?? null
  const start = starts.find((id) => tree.nodes[String(id)]?.kind === 'class-start')
  const scene = drawnScene({
    tree: ownClass ? namedFor(shown, start, artName(baseClassOf(ownClass))) : shown,
    art,
    character: { className: className ?? '', ascendancy: className },
    marked: has,
    wanted: new Set([
      ...missing,
      ...(next ? [next.point, next.to ?? next.point, next.also?.id ?? next.point] : [])
    ]),
    chosen,
    leaving,
    trials,
    sets: sets?.of,
    own,
    isNext: ({ id }) => id === next?.point || id === next?.also?.id
  })
  const pointOf = (id: number | null | undefined): TreePoint | null =>
    scene.byId.get(id ?? -1) ?? null
  const nextPoint = pointOf(next?.point)
  const alsoPoint = pointOf(next?.also?.id)
  const also = alsoPoint && next?.also?.set ? { point: alsoPoint, set: next.also.set } : null
  return {
    scene,
    points: sets?.points ?? spent.size - inAscendancy,
    ascendancy: inAscendancy,
    next: nextPoint && {
      point: nextPoint,
      to: pointOf(next?.to),
      phase: goal?.phase ?? null,
      ...(next?.set !== undefined && { step: { set: next.set, also, isPaid: next.isPaid } })
    },
    ahead: goal?.ahead ?? null,
    target: way && {
      missing: sets?.missing ?? left,
      missingInAscendancy,
      outside: (goal ?? way).outside,
      isOtherClass: way.isOtherClass
    }
  }
}
