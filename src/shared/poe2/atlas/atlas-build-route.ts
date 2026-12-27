import { demand, judge } from './atlas-build-judge'
import type { AtlasBuildProfile, AtlasGoal, AtlasTrait, AtlasWhy } from './atlas-build-types'
import { pointsUsed } from './atlas-paths'
import { atlasReach, type AtlasReach } from './atlas-reach'
import type { AtlasGraph, AtlasPart, AtlasPlan, AtlasSegment, AtlasStep } from './atlas-types'

/** Why a stretch stayed out. */
export type AtlasLeftOut =
  /** `joined`: another part of the route already goes through all of it. */
  | { readonly rule: 'goal' | AtlasTrait | 'option' | 'path' | 'placed' | 'joined' }
  | { readonly rule: 'points'; readonly needs: number }

export type AtlasBuildRoute = {
  /** Null when no stretch serves this person. */
  readonly plan: AtlasPlan | null
  readonly left: readonly { readonly segment: AtlasSegment; readonly why: AtlasLeftOut }[]
  /** The rules cannot tell: nobody wrote whom it is for, or the person did not answer `ask`. */
  readonly open: readonly { readonly segment: AtlasSegment; readonly ask: AtlasTrait | null }[]
  /** Points the route does not use. */
  readonly spare: number
  /** Points already placed past the tree's total, as after a change of the game. */
  readonly over: number
}

type Way = {
  readonly steps: readonly AtlasStep[]
  /** For points another part already has on its way: this stretch says what to do in them. */
  readonly told: readonly AtlasStep[]
  readonly cost: number
}

type Made = {
  readonly placed: ReadonlySet<number>
  readonly options: Map<number, string>
  readonly reach: AtlasReach
  readonly parts: AtlasPart[]
  /** Where each point of the route is written. */
  readonly written: Map<number, { readonly steps: AtlasStep[]; readonly at: number }>
}

/**
 * The stretch's steps with the ways to them, on top of what there is; or why it cannot enter. Null
 * when it costs `limit` or more.
 */
function wayThrough(
  { placed, options, reach, written }: Made,
  segment: AtlasSegment,
  limit: number
): Way | { readonly out: AtlasLeftOut } | null {
  const own = new Map(segment.steps.map((step) => [step.point, step]))
  const steps: AtlasStep[] = []
  const told: AtlasStep[] = []
  const added = new Set<number>()
  let mine = reach
  let cost = 0
  for (const step of segment.steps) {
    const chosen = options.get(step.point)
    if (step.option !== undefined && chosen !== undefined && chosen !== step.option) {
      return { out: { rule: 'option' } }
    }
    const way = mine.wayTo(step.point)
    if (!way) {
      return { out: { rule: 'path' } }
    }
    const asks = step.option !== undefined && chosen === undefined
    const earlier = written.get(step.point)
    if (earlier) {
      if (asks || earlier.steps[earlier.at]?.onTheWay) {
        told.push(step)
      }
    } else if (asks && placed.has(step.point)) {
      steps.push(step)
    }
    for (const point of way) {
      // A later step of the same stretch can lie on the way: its own words go with it.
      steps.push(own.get(point) ?? { point, onTheWay: true })
      added.add(point)
      cost += mine.costOf(point)
    }
    if (cost >= limit) {
      return null
    }
    if (way.length > 0) {
      mine = mine === reach ? reach.copy() : mine
      mine.join(way)
    }
  }
  if (steps.length === 0 && told.length === 0) {
    const all = segment.steps.every(({ point }) => placed.has(point))
    return { out: { rule: all ? 'placed' : 'joined' } }
  }
  return { steps, told, cost }
}

/** Writes the stretch in the route. False when all it says went into the parts before it. */
function enter(made: Made, segment: AtlasSegment, why: readonly AtlasWhy[], way: Way): boolean {
  const { title, goal, warning } = segment
  for (const step of way.told) {
    const place = made.written.get(step.point)
    const before = place?.steps[place.at]
    if (place && before) {
      place.steps[place.at] = before.onTheWay ? step : { ...before, ...step }
    }
  }
  const steps = [...way.steps]
  for (const [at, { point }] of steps.entries()) {
    made.written.set(point, { steps, at })
  }
  for (const { point, option } of [...way.told, ...steps]) {
    if (option !== undefined) {
      made.options.set(point, option)
    }
  }
  made.reach.join(steps.map(({ point }) => point))
  if (steps.length > 0) {
    made.parts.push({
      ...(title ? { title } : {}),
      ...(goal ? { goal } : {}),
      ...(warning ? { warning } : {}),
      why,
      steps
    })
  }
  return steps.length > 0
}

type Waiting = {
  readonly segment: AtlasSegment
  readonly why: readonly AtlasWhy[]
  /** Which of the person's goals it serves, and how much it asks of them. */
  readonly goal: number
  readonly asks: number
}

/**
 * Makes a route out of the package's stretches for one build. The rules only compare what the
 * package says each stretch is for with what the person said; they know nothing else of the game.
 * Order: the person's goals as they ranked them, then what asks less, then the nearest.
 */
export function routeForBuild(
  tree: AtlasGraph,
  segments: readonly AtlasSegment[],
  profile: AtlasBuildProfile,
  goals: readonly AtlasGoal[],
  now: { readonly placed: readonly number[]; readonly options: Readonly<Record<string, string>> }
): AtlasBuildRoute {
  const left: { segment: AtlasSegment; why: AtlasLeftOut }[] = []
  const open: { segment: AtlasSegment; ask: AtlasTrait | null }[] = []
  const waiting: Waiting[] = []
  for (const segment of segments.filter((one) => one.tree === tree.id)) {
    const { fit } = segment
    const verdict = fit ? judge(fit, profile, goals) : null
    if (!fit || !verdict) {
      open.push({ segment, ask: null })
    } else if (verdict.suits === null) {
      open.push({ segment, ask: verdict.ask })
    } else if (verdict.suits) {
      const goal = goals.findIndex((one) => fit.goals.includes(one))
      waiting.push({ segment, why: verdict.why, goal, asks: demand(fit) })
    } else {
      left.push({ segment, why: verdict.out })
    }
  }

  const made: Made = {
    placed: new Set(now.placed),
    options: new Map(
      now.placed.flatMap((id): [number, string][] => {
        const chosen = Object.hasOwn(now.options, id) ? now.options[id] : undefined
        return chosen === undefined ? [] : [[id, chosen]]
      })
    ),
    reach: atlasReach(tree, now.placed),
    parts: [],
    written: new Map()
  }
  const total = tree.points - pointsUsed(tree, now.placed)
  let spare = Math.max(0, total)
  const out = new Map<AtlasSegment, AtlasLeftOut>()
  // The first ones only wait for a nearer one of the same rank.
  let queue = waiting.toSorted((a, b) => a.goal - b.goal || a.asks - b.asks)
  for (;;) {
    let best: { one: Waiting; way: Way } | null = null
    for (const one of queue) {
      if (best && (one.goal !== best.one.goal || one.asks !== best.one.asks)) {
        break
      }
      const way = wayThrough(made, one.segment, best ? best.way.cost : spare + 1)
      if (way && 'out' in way) {
        // None of these reasons goes away when the route grows.
        out.set(one.segment, way.out)
      } else if (way) {
        best = { one, way }
      }
    }
    if (!best) {
      break
    }
    const { one, way } = best
    spare -= way.cost
    if (!enter(made, one.segment, one.why, way)) {
      out.set(one.segment, { rule: 'joined' })
    }
    queue = queue.filter((other) => other !== one && !out.has(other.segment))
  }
  for (const { segment } of waiting) {
    const why = out.get(segment)
    if (why) {
      left.push({ segment, why })
    } else if (queue.some((one) => one.segment === segment)) {
      const way = wayThrough(made, segment, Infinity)
      const needs = way && 'cost' in way ? way.cost : 0
      left.push({ segment, why: { rule: 'points', needs } })
    }
  }
  const { parts } = made
  return {
    plan:
      parts.length > 0
        ? { tree: tree.id, name: { text: '', safe: true }, origin: 'build', parts }
        : null,
    left,
    open,
    spare,
    over: Math.max(0, -total)
  }
}
