import type { AtlasPackageTree } from '../../../../shared/poe2/atlas'
import type { Poe2KeptBuild } from '../../../../shared/poe2/build'
import type { AtlasHeard, LiveState } from '../../../../shared/poe2/live'
import { mayHaveAtlas } from '../../../../shared/poe2/live/endgame-level'
import { buildOf } from '../../../../shared/poe2/live/played-build'
import { useBuild } from '../build/current-build'
import { useKeptBuilds } from '../build/kept-builds'
import { useLive } from '../live/live-store'
import { useAtlasData } from './atlas-data'
import { isOfAnotherAtlas, withGameLines } from './atlas-from-game'
import { atlasOwner } from './atlas-owner'
import { ofTree } from './atlas-progress'
import type { TreeState } from './atlas-saved'
import {
  changeByGame,
  chooseAtlas,
  currentAtlas,
  currentAtlasId,
  useAtlasStore
} from './atlas-store'
import { alikeAtlases, isAtlasInDoubt, isUsedAtlas, resolveAtlas } from './atlas-whose'
import { tellGameInAtlas, type AtlasQuestion } from './game-in-atlas'
import { heldBy, ofOneLeague, partnersOf } from './one-league'

/** The builds that use the Atlas on the screen: one the person tied to two of them is of both. */
function buildsOf(id: string, kept: readonly Poe2KeptBuild[]): readonly Poe2KeptBuild[] {
  const store = useAtlasStore.getState()
  return kept.filter((one) => {
    const others = kept.flatMap(({ id: other, owner }) => (other === one.id ? [] : owner.exact))
    return one.current || resolveAtlas(store, one.owner, others).id === id
  })
}

/** Who plays each of these builds, the one played last first. Only the person can say that two
 *  characters are of one build; by the class alone it is the last one, as the others may be of an
 *  earlier league. */
function playersOf(
  builds: readonly Poe2KeptBuild[],
  kept: readonly Poe2KeptBuild[],
  { characters }: LiveState
): readonly string[] {
  const { isApart } = currentAtlas()
  const all = builds.flatMap((build) => {
    const mine = characters.filter((one) => {
      const found = buildOf(one, kept, characters)
      return found.is === 'build' && found.build.id === build.id
    })
    const said = mine.filter(({ id }) => build.characters.includes(id))
    return said.length > 0 && !isApart ? said : (said.length > 0 ? said : mine).slice(0, 1)
  })
  const ids = new Set(all.map(({ id }) => id))
  return characters.flatMap(({ id }) => (ids.has(id) ? [id] : []))
}

/** What the log says of the Atlas on the screen: the lines surely of it, and what only the person knows. */
function readGame(
  state: LiveState,
  trees: readonly AtlasTreeNow[]
): { readonly lines: readonly AtlasHeard[]; readonly question: AtlasQuestion | null } {
  const { kept } = useKeptBuilds.getState()
  const { apart = {} } = useAtlasStore.getState()
  const all = state.atlas ?? []
  const ids = state.characters.map(({ id }) => id)
  const sure = (currentAtlas().players ?? []).filter((who) => ids.includes(who))
  const players = playersOf(buildsOf(currentAtlasId(), kept), kept, state)
  const league = ofOneLeague(players, all, sure)

  const isStranger = (who: string, group: readonly string[]): boolean =>
    !sure.includes(who) &&
    trees.some(({ tree, before }) => {
      const own = all.filter(
        (line) => line.tree === tree.id && (line.who === who || group.includes(line.who ?? ''))
      )
      return own.some((line) => line.who === who && isOfAnotherAtlas(before, line, own))
    })
  const strangers = league.filter((who) => isStranger(who, league))
  // Only who plays now is worth a question: the ones before may be of an earlier league.
  const [latest] = players
  if (latest !== undefined && !league.includes(latest)) {
    strangers.push(latest)
  }
  const mine = league.filter((who) => !strangers.includes(who))

  const endgame = state.characters.filter(({ level }) => mayHaveAtlas(level))
  // A line of nobody known can only be of one of these.
  const nobody = (group: readonly string[]): readonly null[] =>
    (endgame.length > 0 || kept.length === 1) && endgame.every(({ id }) => group.includes(id))
      ? [null]
      : []
  const here: readonly (string | null)[] = [...mine, ...nobody(mine)]
  const lines = all.filter(({ who }) => here.includes(who))
  if (strangers.length > 0) {
    return { lines, question: { is: 'taken-again', who: strangers, mine } }
  }
  const others = ids.filter(
    (who) =>
      !mine.includes(who) &&
      !players.includes(who) &&
      !mine.some((one) => apart[one]?.includes(who)) &&
      !isStranger(who, mine)
  )
  const graphs = trees.map(({ tree }) => tree)
  const who = mine.length > 0 ? partnersOf(graphs, all, mine, others, nobody) : []
  return { lines, question: who.length > 0 ? { is: 'one-atlas', who, mine } : null }
}

/** A build brought later, of a character the person said uses an Atlas, goes on with that one. */
function goOnShared(state: LiveState): boolean {
  const { atlases } = useAtlasStore.getState()
  const { kept } = useKeptBuilds.getState()
  const id = currentAtlasId()
  const now = currentAtlas()
  if (now.isApart || isUsedAtlas(now)) {
    return false
  }
  const players = playersOf(buildsOf(id, kept), kept, state)
  const shared = Object.keys(atlases).find(
    (one) => one !== id && atlases[one]?.players?.some((who) => players.includes(who))
  )
  if (shared === undefined) {
    return false
  }
  chooseAtlas(shared)
  return true
}

type AtlasTreeNow = { readonly tree: AtlasPackageTree; readonly before: TreeState }

function follow(): void {
  const { state } = useLive.getState()
  const { atlas, both, pointsRead } = useAtlasData.getState()
  const { build } = useBuild.getState()
  const { kept, others } = useKeptBuilds.getState()
  if (!state?.on || !state.atlas?.length || !atlas || !both || !pointsRead || !build) {
    tellGameInAtlas()
    return
  }
  const owner = atlasOwner(build)
  const isKept = kept.some(
    (one) => one.current && one.owner.exact.some((name) => owner.exact.includes(name))
  )
  // While the app asks whose the points are, only the person answers.
  if (!isKept || isAtlasInDoubt(currentAtlasId())) {
    tellGameInAtlas()
    return
  }
  if (goOnShared(state)) {
    // The change of the Atlas brought it here again already.
    return
  }
  if (alikeAtlases(useAtlasStore.getState(), owner, others).length > 0) {
    tellGameInAtlas()
    return
  }
  const now = currentAtlas()
  const trees = atlas.trees.map((tree) => ({ tree, before: ofTree(now, tree.id) }))
  const { lines, question } = readGame(state, trees)
  const theirs =
    question?.is === 'one-atlas'
      ? heldBy([...question.who, ...question.mine, null], state.atlas)
      : null
  const held = heldOf(theirs)
  const changed = trees.flatMap(({ tree, before }): [string, TreeState][] => {
    const after = withGameLines(
      tree,
      before,
      lines.filter((line) => line.tree === tree.id),
      held[tree.id]
    )
    return after === before ? [] : [[tree.id, after]]
  })
  tellGameInAtlas({ question, held })
  if (changed.length > 0) {
    changeByGame({ ...now.trees, ...Object.fromEntries(changed) })
  }
}

const heldOf = (held: ReturnType<typeof heldBy> | null): Record<string, readonly number[]> =>
  Object.fromEntries([...(held ?? [])].map(([tree, points]) => [tree, [...points]]))

/** Marks the points of the Atlas as the game writes them, and the ones it wrote before. */
export function followGameInAtlas(): () => void {
  const stops = [
    useLive.subscribe(follow),
    useAtlasData.subscribe(follow),
    useAtlasStore.subscribe(follow),
    useKeptBuilds.subscribe(follow),
    useBuild.subscribe(follow)
  ]
  follow()
  return () => stops.forEach((stop) => stop())
}
