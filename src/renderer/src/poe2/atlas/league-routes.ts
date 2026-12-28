import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import type { AtlasPlan } from '../../../../shared/poe2/atlas'
import { isRecommended } from './atlas-recommended'
import type { KeptRoute } from './atlas-saved'
import { own, type KeptAtlas } from './atlas-whose'

// The route of a league: the last one chosen with any of its builds, for whoever has none of their own.

const HAND = '0a71a500-0000-4000-8'

/** The id of the route somebody drew in this Atlas, which has none: always the same, whatever changes in it. */
export function handRoute(atlas: string): string {
  let [one, other] = [0x811c9dc5, 0x9e3779b9]
  for (let at = 0; at < atlas.length; at += 1) {
    one = Math.imul(one ^ atlas.charCodeAt(at), 0x01000193)
    other = Math.imul(other ^ atlas.charCodeAt(at), 0x5bd1e995)
  }
  const hex = [one, other].map((part) => (part >>> 0).toString(16).padStart(8, '0')).join('')
  return `${HAND}${hex.slice(0, 3)}-${hex.slice(3, 15)}`
}
export const isHandRoute = (id: string | undefined): boolean => id?.startsWith(HAND) === true

/** Not the recommended one nobody chose, which is there from the start. */
function chosenPlan({ route, trees }: KeptAtlas, tree: string): AtlasPlan | null {
  const plan = own(trees, tree)?.plan ?? null
  return plan && route === undefined && isRecommended(plan) ? null : plan
}

export const hasRoute = (atlas: KeptAtlas): boolean =>
  atlas.route !== undefined || Object.keys(atlas.trees).some((tree) => chosenPlan(atlas, tree))

/** Whose route shows: the one chosen here, or else the last one chosen with any of the others. */
export const leadOf = (mine: KeptAtlas, others: readonly KeptAtlas[]): KeptAtlas =>
  [mine, ...others].find(hasRoute) ?? mine

const read = new WeakMap<KeptAtlas, KeptRoute | null>()

/** The route in use in an Atlas as it is now, to be among the kept ones of the others. */
function routeInUse(atlas: KeptAtlas, id: string): KeptRoute | null {
  const known = read.get(atlas)
  if (known !== undefined) {
    return known
  }
  const { trees, label, route, routes, routeAt = '' } = atlas
  const all = Object.entries(trees)
  const plans = Object.fromEntries(all.flatMap(([tree, { plan }]) => (plan ? [[tree, plan]] : [])))
  const passed = Object.fromEntries(
    all.flatMap(([tree, state]) => (state.passed.length > 0 ? [[tree, state.passed]] : []))
  )
  const [only, ...more] = Object.values(plans)
  const kept = routes?.find((one) => one.id === route)
  const drawn: KeptRoute = {
    id: handRoute(id),
    name: only?.name.text && more.length === 0 ? only.name : { text: label, safe: true },
    by: 'own',
    at: routeAt,
    changed: Object.keys(plans),
    plans,
    passed
  }
  const now = only && hasRoute(atlas) ? (kept ? { ...kept, plans, passed } : drawn) : null
  read.set(atlas, now)
  return now
}

/** The id of the route in use, as the others see it. */
export const idInUse = (atlas: KeptAtlas, id: string): string | undefined =>
  routeInUse(atlas, id)?.id ?? atlas.route

/** Every route within reach of the first Atlas: the kept ones, and those the others use now. */
export function routesSeen(
  [mine, ...others]: readonly KeptAtlas[],
  [id = '', ...ids]: readonly string[]
): readonly KeptRoute[] {
  const routes = new Map(
    [mine, ...others]
      .toReversed()
      .flatMap((one) => (one?.routes ?? []).map((route) => [route.id, route]))
  )
  others.forEach((one, at) => {
    const now = routeInUse(one, ids[at] ?? '')
    if (now && now.id !== mine?.route) {
      routes.set(now.id, now)
    }
  })
  // What the others kept of the one drawn here.
  routes.delete(handRoute(id))
  return [...routes.values()]
}

const plansOf = (atlas: KeptAtlas, isReadyToo: boolean): string =>
  JSON.stringify(
    Object.keys(atlas.trees)
      .toSorted()
      .flatMap((tree) => {
        const plan = atlas.trees[tree]!.plan
        return plan && (isReadyToo || !isRecommended(plan)) ? [[tree, plan]] : []
      })
  )

/** Whether the route chosen is the one the others have: then this build has none of its own, and goes
 *  wherever theirs goes. By its id it is, also when it changed since. */
export function isOfLeague(
  after: KeptAtlas,
  others: readonly KeptAtlas[],
  ids: readonly string[]
): boolean {
  const at = others.findIndex(hasRoute)
  const lead = others[at]
  if (!lead) {
    return false
  }
  const isReadyToo = lead.route !== undefined
  return (
    after.route === idInUse(lead, ids[at] ?? '') ||
    plansOf(after, isReadyToo) === plansOf(lead, isReadyToo)
  )
}

const hasSamePlans = (before: KeptAtlas, after: KeptAtlas): boolean =>
  Object.keys({ ...before.trees, ...after.trees }).every(
    (tree) => chosenPlan(before, tree) === chosenPlan(after, tree)
  )

/** `after` with when its route was chosen. Marking a point does not make it the last one. */
export function dated(before: KeptAtlas, after: KeptAtlas): KeptAtlas {
  const { routeAt: _routeAt, ...rest } = after
  if (!hasRoute(after)) {
    return rest
  }
  const isSame = hasRoute(before) && before.route === after.route && hasSamePlans(before, after)
  const routeAt = isSame ? (before.routeAt ?? before.at) : after.at
  return routeAt === undefined ? rest : { ...rest, routeAt }
}

type Atlases = Readonly<Record<string, KeptAtlas>>

const routesOf = (atlases: Atlases): readonly KeptRoute[] =>
  Object.entries(atlases).flatMap(([id, one]) => {
    const now = routeInUse(one, id)
    return [...(now ? [now] : []), ...(one.routes ?? [])]
  })

/** A route taken out with one build stays with whoever still goes back to it. */
function withWayBack(before: Atlases, after: Atlases): Atlases {
  const there = new Set(routesOf(after).map(({ id }) => id))
  const lost = Object.entries(after).flatMap(([id, one]): [string, KeptAtlas][] => {
    const route = there.has(one.before ?? '')
      ? undefined
      : routesOf(before).find((kept) => kept.id === one.before)
    return route ? [[id, { ...one, routes: [...(one.routes ?? []), route] }]] : []
  })
  return lost.length > 0 ? { ...after, ...Object.fromEntries(lost) } : after
}

/** With what was `written`. A route that changed while another build uses or keeps it gets a new id: one id
 *  is always one route, so neither takes the place of the other. Going back leads to the changed one. */
export function withOwnIds(before: Atlases, written: Atlases): Atlases {
  let all: Atlases = { ...before, ...written }
  for (const [id, atlas] of Object.entries(written)) {
    const was = before[id]
    const isChanged = was && was.route === atlas.route && !hasSamePlans(was, atlas)
    const now = isChanged ? routeInUse(atlas, id) : null
    if (!now) {
      continue
    }
    const isThere = ([other, one]: readonly [string, KeptAtlas]): boolean =>
      other !== id &&
      (idInUse(one, other) === now.id || one.routes?.some((route) => route.id === now.id) === true)
    if (!Object.entries(all).some(isThere)) {
      continue
    }
    const route = createNonSecureContextUuid()
    const others = Object.entries(all).map(([other, one]) => [
      other,
      one.before === now.id ? { ...one, before: route } : one
    ])
    const routes = (atlas.routes ?? []).filter((one) => one.id !== now.id)
    all = {
      ...Object.fromEntries(others),
      [id]: { ...atlas, route, routes: [...routes, { ...now, id: route }] }
    }
  }
  return withWayBack(before, all)
}
