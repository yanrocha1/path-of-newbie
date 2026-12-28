import type { Poe2KeptBuild } from '../../../../shared/poe2/build'
import { buildOf } from '../../../../shared/poe2/live/played-build'
import { useKeptBuilds } from '../build/kept-builds'
import { useLive } from '../live/live-store'
import { newerOf } from './atlas-from-game'
import { isRecommended } from './atlas-recommended'
import { setAside } from './atlas-routes'
import { EMPTY_TREE, type AtlasAnswers, type TreeState } from './atlas-saved'
import {
  currentAtlas,
  currentAtlasId,
  currentOwner,
  newLabel,
  saveTied,
  setPlayersApart,
  useAtlasStore
} from './atlas-store'
import { isAtlasInDoubt, OLD_ID, own, resolveAtlas, type KeptAtlas } from './atlas-whose'

const joined = <T>(one: readonly T[], other: readonly T[]): readonly T[] => [
  ...new Set([...one, ...other])
]

/** One Atlas of the game that was kept in two: what the person marked in either stays. */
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
    past: mine.past.map((change) =>
      change.placed ? { ...change, placed: joined(change.placed, more) } : change
    ),
    ...(Object.keys(game).length > 0 ? { game } : {})
  }
}

const hasRoute = ({ route, trees }: KeptAtlas): boolean =>
  route !== undefined || Object.values(trees).some(({ plan }) => plan && !isRecommended(plan))

/** What the person never answered in the one on the screen, they may have answered in the other. */
function joinedAnswers(mine: AtlasAnswers, theirs: AtlasAnswers): AtlasAnswers {
  const said = Object.entries(mine.profile).filter(([, answer]) => answer !== null)
  return {
    ...mine,
    profile: { ...theirs.profile, ...Object.fromEntries(said) },
    goals: mine.goals.length > 0 ? mine.goals : theirs.goals
  }
}

/** The route of the one on the screen goes on, and the other one's stays among the kept ones. When only
 *  the other has a route of its own, that one goes on. */
export function joinedAtlas(mine: KeptAtlas, theirs: KeptAtlas): KeptAtlas {
  const isTheirs = !hasRoute(mine) && hasRoute(theirs)
  const { atlas: aside } = hasRoute(theirs) ? setAside(theirs) : { atlas: theirs }
  const lead = isTheirs ? theirs : mine
  const trees = joined(Object.keys(mine.trees), Object.keys(theirs.trees)).map((tree) => {
    const [one, other] = [mine, theirs].map(({ trees: all }) => own(all, tree) ?? EMPTY_TREE)
    const { plan, passed } = own(lead.trees, tree) ?? EMPTY_TREE
    return [tree, { ...joinedTree(one!, other!), plan, passed }] as const
  })
  const routes = [
    ...(isTheirs ? (theirs.routes ?? []) : (aside.routes ?? [])),
    ...(mine.routes ?? [])
  ]
  const { route, before } = lead
  const { route: _route, before: _before, ...rest } = mine
  return {
    ...rest,
    trees: Object.fromEntries(trees),
    answers: joinedAnswers(mine.answers, theirs.answers),
    ...(routes.length > 0 ? { routes } : {}),
    ...(route === undefined ? {} : { route }),
    ...(before === undefined ? {} : { before })
  }
}

function freeId(atlases: Readonly<Record<string, KeptAtlas>>): string {
  let count = 1
  while (own(atlases, `${OLD_ID}#${count}`)) {
    count += 1
  }
  return `${OLD_ID}#${count}`
}

/** The Atlas on the screen, joined with these, is of whoever used them. They are kept as they were. */
function shareCurrent(atlas: KeptAtlas, ids: readonly string[], names: readonly string[]): void {
  const { atlases, of, guessed } = useAtlasStore.getState()
  const owner = currentOwner()
  const id = currentAtlasId()
  if (!owner || isAtlasInDoubt(id)) {
    return
  }
  const theirs = Object.keys(of).filter((name) => ids.includes(of[name]!))
  const all = [...theirs, ...names, ...owner.exact]
  // Left with no build, the one from before builds would go to the next new build.
  const kept = Object.entries(atlases).map(([one, was]) => [
    one === OLD_ID && ids.includes(one) ? freeId(atlases) : one,
    was
  ])
  saveTied(id, {
    atlases: {
      ...Object.fromEntries(kept),
      [id]: { ...atlas, label: atlas.label || newLabel(owner), at: new Date().toISOString() }
    },
    of: { ...of, ...Object.fromEntries(all.map((name) => [name, id])) },
    guessed: Object.fromEntries(Object.entries(guessed).filter(([name]) => !all.includes(name)))
  })
}

/** The Atlases of the builds these play, but the one on the screen. */
function atlasesOf(who: readonly string[]): readonly string[] {
  const { kept } = useKeptBuilds.getState()
  const characters = useLive.getState().state?.characters ?? []
  const store = useAtlasStore.getState()
  const idOf = ({ id, owner }: Poe2KeptBuild): string =>
    resolveAtlas(
      store,
      owner,
      kept.flatMap((other) => (other.id === id ? [] : other.owner.exact))
    ).id
  const ids = characters.flatMap((one) => {
    const played = buildOf(one, kept, characters)
    return who.includes(one.id) && played.is === 'build' ? [idOf(played.build)] : []
  })
  return [...new Set(ids)].filter((id) => id !== currentAtlasId() && !isAtlasInDoubt(id))
}

/** The person says that these have the Atlas on the screen, also from here on. */
export function shareAtlas(who: readonly string[], mine: readonly string[]): void {
  const { atlases } = useAtlasStore.getState()
  const ids = atlasesOf(who)
  const all = ids.reduce((atlas, id) => {
    const theirs = own(atlases, id)
    return theirs ? joinedAtlas(atlas, theirs) : atlas
  }, currentAtlas())
  const theirs = ids.flatMap((id) => own(atlases, id)?.players ?? [])
  const players = joined(joined(all.players ?? [], mine), joined(who, theirs))
  shareCurrent({ ...all, players }, ids, buildNamesOf(who))
}

/** Also of a build that never opened the Atlas. */
function buildNamesOf(who: readonly string[]): readonly string[] {
  const { kept } = useKeptBuilds.getState()
  const characters = useLive.getState().state?.characters ?? []
  return characters.flatMap((one) => {
    const played = buildOf(one, kept, characters)
    return who.includes(one.id) && played.is === 'build' ? played.build.owner.exact : []
  })
}

/** They are not asked about together again, whichever of the builds is on the screen. */
export function keepPlayersApart(who: readonly string[], mine: readonly string[]): void {
  const apart = { ...useAtlasStore.getState().apart }
  for (const [one, others] of [
    ...who.map((id) => [id, mine] as const),
    ...mine.map((id) => [id, who] as const)
  ]) {
    apart[one] = joined(own(apart, one) ?? [], others)
  }
  setPlayersApart(apart)
}
