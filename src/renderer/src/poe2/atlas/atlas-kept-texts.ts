import type { AtlasPackage, AtlasPart, AtlasPlan, AtlasText } from '../../../../shared/poe2/atlas'
import { summaryKey } from '../../../../shared/poe2/build/build-summary'
import type { AtlasProgress, KeptRoute, TreeState } from './atlas-saved'

// A kept route's hidden texts stay out of this PC while spoilers are off: a number and the neutral
// words take the place of each one, and the Atlas file, which has them, says them again.

type Trees = {
  readonly trees: Readonly<Record<string, TreeState>>
  readonly routes?: readonly KeptRoute[]
}
/** `like` is what the file has in the same place of the route, when that is known. */
type Change<Out> = (text: AtlasText, like?: AtlasText) => Out
type Like = { readonly name?: AtlasText; readonly parts: readonly (AtlasPart | undefined)[] }

function numberOf({ text, neutral, number }: AtlasText): number {
  if (number !== undefined) {
    return number
  }
  const [hash = '', length = ''] = summaryKey(JSON.stringify([text, neutral ?? null])).split('-')
  return Number.parseInt(hash, 36) * 10_000 + (Number.parseInt(length, 36) % 10_000)
}

function partWith<Out>(part: AtlasPart, change: Change<Out>, like?: AtlasPart) {
  const { title, goal, warning, steps } = part
  return {
    ...part,
    ...(title ? { title: change(title, like?.title) } : {}),
    ...(goal ? { goal: change(goal, like?.goal) } : {}),
    ...(warning ? { warning: change(warning, like?.warning) } : {}),
    steps: steps.map((step) => {
      const same = like?.steps.filter(({ point }) => point === step.point) ?? []
      const reason = same.find((one) => one.reason)?.reason
      const gate = same.find((one) => one.gate)?.gate
      return {
        ...step,
        ...(step.reason ? { reason: change(step.reason, reason) } : {}),
        ...(step.gate ? { gate: change(step.gate, gate) } : {})
      }
    })
  }
}

function textsWith<Out>(
  { trees, routes }: Trees,
  change: Change<Out>,
  likeOf?: (plan: AtlasPlan) => Like
) {
  const planWith = (plan: AtlasPlan) => {
    const like = likeOf?.(plan)
    return {
      ...plan,
      name: change(plan.name, like?.name),
      parts: plan.parts.map((part, at) => partWith(part, change, like?.parts[at]))
    }
  }
  const within = <T extends Partial<AtlasProgress>>(now: T) =>
    now.plan ? { ...now, plan: planWith(now.plan) } : now
  return {
    trees: Object.fromEntries(
      Object.entries(trees).map(([tree, state]) => [
        tree,
        { ...within(state), past: state.past.map(within) }
      ])
    ),
    ...(routes
      ? {
          routes: routes.map((route) => ({
            ...route,
            name: change(route.name),
            ...(route.why ? { why: change(route.why) } : {}),
            plans: Object.fromEntries(
              Object.entries(route.plans).map(([tree, plan]) => [tree, planWith(plan)])
            )
          }))
        }
      : {})
  }
}

const pointsOf = (parts: readonly AtlasPart[]): readonly number[] =>
  parts.flatMap(({ steps }) => steps.map(({ point }) => point))

/** The one with the most points in common: at least half of the shorter of the two. */
function nearest<T>(
  points: readonly number[],
  all: readonly T[],
  partsOf: (one: T) => readonly AtlasPart[]
): T | undefined {
  let best: { one: T; shared: number } | undefined
  for (const one of all) {
    const others = new Set(pointsOf(partsOf(one)))
    const shared = points.filter((point) => others.has(point)).length
    const isNear = shared > 0 && shared * 2 >= Math.min(points.length, others.size)
    if (isNear && shared > (best?.shared ?? 0)) {
      best = { one, shared }
    }
  }
  return best?.one
}

/** Where a kept route came from in the file. Texts of the AI or of another person have no place. */
function placeIn({ routes, segments }: AtlasPackage, plan: AtlasPlan): Like {
  const { tree, origin, parts, name } = plan
  const ofTree = routes.filter((route) => route.tree === tree)
  const own = parts.filter(({ opinion }) => !opinion)
  const named = ofTree.filter((route) => numberOf(route.name) === numberOf(name))
  const route =
    origin === 'package'
      ? nearest(pointsOf(own), named.length > 0 ? named : ofTree, (one) => one.parts)
      : undefined
  const known =
    route?.parts ?? (origin === 'build' ? segments.filter((segment) => segment.tree === tree) : [])
  return {
    name: route?.name,
    parts: parts.map((part) => {
      const near = nearest(pointsOf([part]), known, (one) => [one])
      // A point can have gone to another part since.
      const steps = [...(near ? [near] : []), ...known].flatMap((one) => one.steps)
      return part.opinion ? undefined : { ...near, steps }
    })
  }
}

/** For what is written on this PC: a text that is not safe becomes its number and neutral words. */
export function textsNumbered(atlases: Readonly<Record<string, Trees>>): object {
  const change = (text: AtlasText): AtlasText | number => {
    // An empty one has nothing to hide.
    if (text.safe === true || (!text.text && text.number === undefined)) {
      return text
    }
    const { neutral } = text
    return neutral ? { text: '', neutral, number: numberOf(text) } : numberOf(text)
  }
  return Object.fromEntries(
    Object.entries(atlases).map(([id, atlas]) => [id, { ...atlas, ...textsWith(atlas, change) }])
  )
}

/**
 * The numbers become the file's texts, by what they say or else by their place in the route; one
 * that has neither stays hidden. A kept text the file no longer calls safe hides too.
 */
export function textsOfFile<T extends Trees>(
  atlases: Readonly<Record<string, T>>,
  file: AtlasPackage
): Readonly<Record<string, T>> {
  const known = new Map<number, AtlasText>()
  const learn = (text: AtlasText): AtlasText => {
    if (text.safe !== true) {
      known.set(numberOf({ text: text.text }), text).set(numberOf(text), text)
    }
    return text
  }
  for (const { name, parts } of file.routes) {
    learn(name)
    parts.forEach((part) => partWith(part, learn))
  }
  file.segments.forEach((part) => partWith(part, learn))
  const change = (text: AtlasText, like?: AtlasText): AtlasText => {
    const isOnlyNumber = text.number !== undefined
    const isUnsafeNow = text.safe === true && like !== undefined && like.safe !== true
    return known.get(numberOf(text)) ?? (like && (isOnlyNumber || isUnsafeNow) ? like : text)
  }
  return Object.fromEntries(
    Object.entries(atlases).map(([id, atlas]) => [
      id,
      { ...atlas, ...textsWith(atlas, change, (plan) => placeIn(file, plan)) }
    ])
  )
}
