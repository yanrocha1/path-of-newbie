import { linesFollowed, newerOf, withoutLinesOf } from './atlas-from-game'
import { isRecommended } from './atlas-recommended'
import { EMPTY_TREE, type AtlasAnswers, type KeptRoute, type TreeState } from './atlas-saved'
import { own, type KeptAtlas } from './atlas-whose'

// Each build keeps what was done with it on the screens, and what shows is all of the league: the points
// and the answers of every one, and one route. Nothing is ever moved from one to another, so a character
// can be set apart, and come back, without losing any.

const joined = <T>(one: readonly T[], other: readonly T[]): readonly T[] => [
  ...new Set([...one, ...other])
]
const treeOf = ({ trees }: KeptAtlas, tree: string): TreeState => own(trees, tree) ?? EMPTY_TREE

const hasRoute = ({ route, trees }: KeptAtlas): boolean =>
  route !== undefined ||
  Object.values(trees).some(({ plan }) => plan !== null && !isRecommended(plan))

/** Whose route shows: the one chosen here, or else the last one chosen with any of the others. */
export const leadOf = (mine: KeptAtlas, others: readonly KeptAtlas[]): KeptAtlas =>
  [mine, ...others].find(hasRoute) ?? mine

function joinedTree(mine: TreeState, theirs: TreeState): TreeState {
  const { game, isOut } = newerOf(mine, theirs)
  const more = theirs.placed.filter((point) => !isOut(point))
  return {
    ...mine,
    placed: joined(
      mine.placed.filter((point) => !isOut(point)),
      more
    ),
    options: { ...theirs.options, ...mine.options },
    // Undoing takes back what was done here, never what the others have.
    past: mine.past.map((change) =>
      change.placed ? { ...change, placed: joined(change.placed, more) } : change
    ),
    ...(Object.keys(game).length > 0 ? { game } : {})
  }
}

function joinedAnswers(mine: AtlasAnswers, theirs: AtlasAnswers): AtlasAnswers {
  const said = Object.entries(mine.profile).filter(([, answer]) => answer !== null)
  return {
    profile: { ...theirs.profile, ...Object.fromEntries(said) },
    goals: mine.goals.length > 0 ? mine.goals : theirs.goals
  }
}

/** The Atlas of the league as the build of `mine` sees it. `strangers`: the characters who have another. */
export function seenAtlas(
  mine: KeptAtlas,
  others: readonly KeptAtlas[],
  strangers: readonly string[]
): KeptAtlas {
  const lead = leadOf(mine, others)
  const all = [mine, ...others]
  const keys = [...new Set(all.flatMap(({ trees }) => Object.keys(trees)))]
  const trees = keys.map((tree) => {
    const [first, ...rest] = all.map((one) => withoutLinesOf(treeOf(one, tree), strangers))
    const { plan, passed } = treeOf(lead, tree)
    const ready =
      lead.route === undefined
        ? all.map((one) => treeOf(one, tree).plan).find((one) => one && isRecommended(one))
        : null
    return [tree, { ...rest.reduce(joinedTree, first!), plan: plan ?? ready ?? null, passed }]
  })
  const routes = new Map(
    all.toReversed().flatMap((one) => (one.routes ?? []).map((route) => [route.id, route]))
  )
  const { route: _route, before: _before, routes: _routes, ...rest } = mine
  const { route, before } = lead
  return {
    ...rest,
    trees: Object.fromEntries(trees),
    answers: others.reduce((sum, one) => joinedAnswers(sum, one.answers), mine.answers),
    ...(routes.size > 0 ? { routes: [...routes.values()] } : {}),
    ...(route === undefined ? {} : { route }),
    ...(before === undefined ? {} : { before })
  }
}

type Fields = Readonly<Record<string, unknown>>

/** `kept` with what is new or different in `after`, and without what is no longer there. */
function patched<T extends Fields>(kept: T, before: T, after: T): T {
  const gone = Object.keys(before).filter((key) => !Object.hasOwn(after, key))
  return Object.fromEntries([
    ...Object.entries(kept).filter(([key]) => !gone.includes(key)),
    ...Object.entries(after).filter(([key, value]) => before[key] !== value)
  ]) as T
}

type Change = { readonly before: TreeState; readonly after: TreeState }

/** What was taken out on the screen goes out of every Atlas that had it, also when it is undone there. */
function withoutTaken(state: TreeState, { before, after }: Change): TreeState {
  const has = new Set(after.placed)
  const gone = new Set(before.placed.filter((point) => !has.has(point)))
  const isSame = (point: string): boolean => before.options[point] === after.options[point]
  const without = (points: readonly number[]): readonly number[] =>
    gone.size > 0 ? points.filter((point) => !gone.has(point)) : points
  return {
    ...state,
    placed: without(state.placed),
    options: Object.fromEntries(Object.entries(state.options).filter(([point]) => isSame(point))),
    past: state.past.map((change) =>
      change.placed ? { ...change, placed: without(change.placed) } : change
    )
  }
}

function withDone(state: TreeState, change: Change, others: readonly TreeState[]): TreeState {
  const { before, after } = change
  const had = new Set(before.placed)
  const { placed } = withoutTaken(state, change)
  const theirs = new Set(others.flatMap((one) => withoutTaken(one, change).placed))
  const game = patched(state.game ?? {}, before.game ?? {}, after.game ?? {})
  return {
    ...state,
    placed: joined(
      placed,
      after.placed.filter((point) => !had.has(point))
    ),
    options: patched(state.options, before.options, after.options),
    // The points of the others come from them, every time it is seen.
    past: after.past.map((one) =>
      one.placed
        ? {
            ...one,
            placed: one.placed.filter((id) => !theirs.has(id) || state.placed.includes(id))
          }
        : one
    ),
    ...(Object.keys(game).length > 0 ? { game } : {})
  }
}

const plansOf = ({ trees }: KeptAtlas): string =>
  JSON.stringify(
    Object.keys(trees)
      .toSorted()
      .flatMap((tree) => (trees[tree]!.plan ? [[tree, trees[tree]!.plan]] : []))
  )

/** Whether the route on the screen is the one the others have: then there is none of this build alone. */
const isOfLeague = (after: KeptAtlas, [first, ...rest]: readonly KeptAtlas[]): boolean =>
  first !== undefined &&
  hasRoute(leadOf(first, rest)) &&
  plansOf(after) === plansOf(seenAtlas(first, rest, []))

/** What changed on the screen, back in the Atlases it is made of; the first one is of the build on it.
 *  Another route chosen is of this build alone, and a change to the one of the league is of all. */
export function atlasesWritten(
  before: KeptAtlas,
  after: KeptAtlas,
  [mine, ...others]: readonly [KeptAtlas, ...KeptAtlas[]]
): readonly [KeptAtlas, ...KeptAtlas[]] {
  const isChosen = after.route !== before.route
  const isBack = isChosen && isOfLeague(after, others)
  const lead = isBack ? null : isChosen ? mine : leadOf(mine, others)
  const trees = [...new Set([...Object.keys(before.trees), ...Object.keys(after.trees)])]
  const changed = trees.filter((tree) => own(before.trees, tree) !== own(after.trees, tree))
  // Changed by the person, a route the app had ready is one they chose.
  const isTouched = changed.some((tree) => {
    const { plan } = treeOf(before, tree)
    return plan !== null && plan !== treeOf(after, tree).plan
  })
  const route = after.route ?? (isTouched ? '' : undefined)
  const written = (atlas: KeptAtlas, points: (tree: string, change: Change) => TreeState) => ({
    ...atlas.trees,
    ...Object.fromEntries(
      (isChosen && atlas === mine ? trees : changed).map((tree) => {
        const change = { before: treeOf(before, tree), after: treeOf(after, tree) }
        const { plan, passed } = isBack && atlas === mine ? EMPTY_TREE : change.after
        const isRouted = atlas === lead || (isBack && atlas === mine)
        return [tree, { ...points(tree, change), ...(isRouted ? { plan, passed } : {}) }]
      })
    )
  })

  const wasThere = new Map(before.routes?.map((one) => [one.id, one]))
  const isMine = (one: KeptRoute): boolean =>
    wasThere.get(one.id) !== one ||
    mine.routes?.some(({ id }) => id === one.id) === true ||
    (isChosen && (one.id === after.route || one.id === after.before))
  const routes = (after.routes ?? []).filter(isMine)
  const { route: _route, before: _before, routes: _routes, ...rest } = after
  const inUse = lead === mine ? { route, before: after.before } : isBack ? {} : mine
  const { answers } = mine
  return [
    {
      ...rest,
      trees: written(mine, (tree, change) =>
        withDone(
          treeOf(mine, tree),
          change,
          others.map((one) => treeOf(one, tree))
        )
      ),
      answers: {
        profile: patched(answers.profile, before.answers.profile, after.answers.profile),
        goals: before.answers.goals === after.answers.goals ? answers.goals : after.answers.goals
      },
      ...(routes.length > 0 ? { routes } : {}),
      ...(inUse.route === undefined ? {} : { route: inUse.route }),
      ...(inUse.before === undefined ? {} : { before: inUse.before })
    },
    ...others.map((one) => ({
      ...one,
      trees: written(one, (tree, change) => withoutTaken(treeOf(one, tree), change)),
      ...(one === lead && route !== undefined ? { route } : {}),
      ...(one === lead && isTouched && after.at ? { at: after.at } : {})
    }))
  ]
}

/** Of what shows, only what is of one build: what was done with it, and what the game told of its players. */
export function atlasApart(
  seen: KeptAtlas,
  mine: KeptAtlas,
  players: readonly string[]
): KeptAtlas {
  const trees = Object.entries(seen.trees).map(([tree, state]) => {
    const kept = treeOf(mine, tree)
    const theirs = linesFollowed(tree, state).filter(({ who }) => players.includes(who ?? ''))
    const told = new Map(theirs.map(({ point }) => [String(point), state.game?.[String(point)]]))
    const game = { ...kept.game, ...Object.fromEntries(told) }
    return [
      tree,
      {
        ...kept,
        placed: joined(
          kept.placed,
          state.placed.filter((point) => told.has(String(point)))
        ),
        // An undo from before may bring back points of the others.
        past: [],
        ...(Object.keys(game).length > 0 ? { game } : {})
      }
    ]
  })
  return {
    ...mine,
    trees: Object.fromEntries(trees),
    isOtherLeague: true,
    ...(players.length > 0 ? { players } : {})
  }
}
