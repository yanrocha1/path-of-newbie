import { mechanicName, mechanicPlan } from '../../../../shared/poe2/atlas-tools/ready-routes'
import type { AtlasPlan, AtlasText } from '../../../../shared/poe2/atlas'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useAtlasData } from './atlas-data'
import { ofTree } from './atlas-progress'
import { isRecommended, recommendedNow } from './atlas-recommended'
import { optionsAsked } from './atlas-from-game'
import { EMPTY_TREE, type KeptRoute, type TreeState } from './atlas-saved'
import { changeKept, currentAtlas } from './atlas-store'
import { own, type KeptAtlas } from './atlas-whose'

// The routes of one Atlas. Using one changes, in a single write, what every tree follows; the points
// the person placed never change, and the route that was there stays among the kept ones.

const MOST_OFFERED = 20
const MOST_KEPT = 40

const treesOf = (atlas: KeptAtlas): readonly string[] => [
  ...new Set([
    ...Object.keys(atlas.trees),
    ...(useAtlasData.getState().atlas?.trees.map(({ id }) => id) ?? [])
  ])
]

function plansNow(atlas: KeptAtlas): Pick<KeptRoute, 'plans' | 'passed'> {
  const all = treesOf(atlas).map((tree) => [tree, ofTree(atlas, tree)] as const)
  return {
    plans: Object.fromEntries(all.flatMap(([tree, { plan }]) => (plan ? [[tree, plan]] : []))),
    passed: Object.fromEntries(
      all.flatMap(([tree, { passed }]) => (passed.length > 0 ? [[tree, passed]] : []))
    )
  }
}

export const currentPlans = (): Readonly<Record<string, AtlasPlan>> =>
  plansNow(currentAtlas()).plans

/** Offers go first, the oldest; the one in use and the one before it never do. */
function withinLimits(atlas: KeptAtlas): KeptAtlas {
  const { routes = [], route, before } = atlas
  const isHeld = ({ id }: KeptRoute): boolean => id === route || id === before
  const extra = (all: readonly KeptRoute[], most: number): readonly KeptRoute[] =>
    all.filter((one) => !isHeld(one)).slice(0, Math.max(all.length - most, 0))
  const gone = new Set([
    ...extra(
      routes.filter(({ offered }) => offered),
      MOST_OFFERED
    ),
    ...extra(
      routes.filter(({ offered }) => !offered),
      MOST_KEPT
    )
  ])
  return { ...atlas, routes: routes.filter((one) => !gone.has(one)) }
}

/** The atlas with the route it has now kept as it is, and its id; an empty one when it has none. */
export function setAside(atlas: KeptAtlas): { readonly atlas: KeptAtlas; readonly left: string } {
  const { routes = [] } = atlas
  const now = plansNow(atlas)
  if (routes.some(({ id }) => id === atlas.route)) {
    const kept = routes.map((one) => (one.id === atlas.route ? { ...one, ...now } : one))
    return { atlas: { ...atlas, routes: kept }, left: atlas.route ?? '' }
  }
  const plans = Object.values(now.plans)
  if (plans.length === 0) {
    return { atlas, left: '' }
  }
  const [only] = plans
  const isReady = plans.length === 1 && only !== undefined && isRecommended(only)
  const made: KeptRoute = {
    id: createNonSecureContextUuid(),
    name: only && plans.length === 1 ? only.name : { text: '', safe: true },
    by: isReady ? 'app' : 'own',
    at: new Date().toISOString(),
    changed: Object.keys(now.plans),
    ...now
  }
  return { atlas: { ...atlas, routes: [...routes, made] }, left: made.id }
}

function followed(
  atlas: KeptAtlas,
  next: Pick<KeptRoute, 'plans' | 'passed'>,
  asking: readonly string[]
): KeptAtlas['trees'] {
  return Object.fromEntries(
    treesOf(atlas).flatMap((tree): [string, TreeState][] => {
      const state = own(atlas.trees, tree)
      const plan = own(next.plans, tree) ?? null
      if (!state && !plan) {
        return []
      }
      const { placed, options, past, game } = state ?? EMPTY_TREE
      return [
        [
          tree,
          {
            placed,
            options,
            plan,
            ...(game ? { game: asking.includes(tree) ? optionsAsked(game, plan) : game } : {}),
            passed: own(next.passed, tree) ?? [],
            // An undo from before belongs to the other route: only the points can still be undone.
            past: past
              .map(({ plan: _plan, passed: _passed, ...points }) => points)
              .filter((change) => Object.keys(change).length > 0)
          }
        ]
      ]
    })
  )
}

/** An offer over what the person follows now: only the trees it was made for change. */
function laid(
  atlas: KeptAtlas,
  { plans, changed }: KeptRoute
): Pick<KeptRoute, 'plans' | 'passed'> {
  const now = plansNow(atlas)
  const others = <T>(all: Readonly<Record<string, T>>): Record<string, T> =>
    Object.fromEntries(Object.entries(all).filter(([tree]) => !changed.includes(tree)))
  const own = Object.entries(plans).filter(([tree]) => changed.includes(tree))
  return { plans: { ...others(now.plans), ...Object.fromEntries(own) }, passed: others(now.passed) }
}

function using(atlas: KeptAtlas, id: string): KeptAtlas {
  const next = atlas.routes?.find((one) => one.id === id)
  if (atlas.route === id || (!next && id !== '')) {
    return atlas
  }
  const { atlas: kept, left } = setAside(atlas)
  const { offered, ...route } = next ?? { plans: {}, passed: {} }
  const taken = offered && next ? { ...route, ...laid(atlas, next) } : route
  return withinLimits({
    ...kept,
    trees: followed(kept, taken, offered && next ? next.changed : []),
    routes: (kept.routes ?? []).map((one) => (one.id === id && next ? (taken as KeptRoute) : one)),
    route: id,
    before: left
  })
}

/** The recommended order for the main tree, over what the person has there. */
export function followRecommended(tree: string): void {
  const plan = recommendedNow(ofTree(currentAtlas(), tree))
  if (plan) {
    putInUse(
      offerRoute(
        { name: plan.name, plans: { ...currentPlans(), [tree]: plan }, changed: [tree] },
        'app'
      )
    )
  }
}

export type MadeRoute = {
  readonly name: AtlasText
  readonly why?: AtlasText
  readonly plans: KeptRoute['plans']
  readonly changed: readonly string[]
}

/** Kept at once, so its card still works after the app closes. */
export function offerRoute(made: MadeRoute, by: 'ai' | 'app'): string {
  const route: KeptRoute = {
    id: createNonSecureContextUuid(),
    by,
    at: new Date().toISOString(),
    offered: true,
    passed: {},
    ...made
  }
  changeKept((atlas) => withinLimits({ ...atlas, routes: [...(atlas.routes ?? []), route] }))
  return route.id
}

export const putInUse = (id: string): void => changeKept((atlas) => using(atlas, id))

export const canGoBack = ({ route, before }: KeptAtlas): boolean =>
  route !== undefined && before !== undefined

/** The same steps and words, also when one of them was read from the disk. */
export const isSamePlan = (one?: AtlasPlan | null, other?: AtlasPlan | null): boolean =>
  JSON.stringify(one ?? null) === JSON.stringify(other ?? null)

/** Whether going back takes nothing from any other tree. */
export function backChangesOnly(atlas: KeptAtlas, tree: string): boolean {
  const before = atlas.routes?.find(({ id }) => id === atlas.before)
  if (!canGoBack(atlas) || (!before && atlas.before !== '')) {
    return false
  }
  const now = plansNow(atlas)
  const { plans, passed } = before ?? { plans: {}, passed: {} }
  return treesOf(atlas).every(
    (id) =>
      id === tree ||
      (isSamePlan(own(now.plans, id), own(plans, id)) &&
        String(own(now.passed, id) ?? []) === String(own(passed, id) ?? []))
  )
}

export function goBack(): void {
  const { before } = currentAtlas()
  if (before !== undefined) {
    changeKept((atlas) => using(atlas, before))
  }
}

/** Takes back the route the app made by a click that was not meant. */
export function undoMade(): void {
  const { route: made, before } = currentAtlas()
  if (made && before !== undefined) {
    changeKept((atlas) => {
      const { before: _before, route, ...back } = using(atlas, before)
      const routes = back.routes?.filter(({ id }) => id !== made)
      // Without a route again, as if the click never was.
      return { ...back, routes, ...(route ? { route } : {}) }
    })
  }
}

/** One mechanic made by the app, over the main tree and what was already begun. */
export function makeByApp(tree: string): void {
  const { atlas, both } = useAtlasData.getState()
  const found = atlas?.trees.find(({ id }) => id === tree)
  if (!atlas || !found) {
    return
  }
  const { language } = usePoe2Preferences.getState()
  const name = mechanicName(language, found.name.text)
  const state = ofTree(currentAtlas(), tree)
  const plan = mechanicPlan(both?.en ?? atlas, tree, name, state)
  if (!plan) {
    return
  }
  const begun = Object.entries(currentPlans()).filter(([id]) => {
    const isMain = atlas.trees.some((one) => one.id === id && one.kind === 'main')
    return isMain || ofTree(currentAtlas(), id).placed.length > 0
  })
  const { safe } = found.name
  putInUse(
    offerRoute(
      {
        name: { text: name, ...(safe ? { safe } : {}) },
        plans: { ...Object.fromEntries(begun), [tree]: plan },
        changed: [tree]
      },
      'app'
    )
  )
}
