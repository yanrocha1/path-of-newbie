import type { Poe2KeptBuild } from '../../../../shared/poe2/build'
import type { AtlasHeard, LiveState } from '../../../../shared/poe2/live'
import { buildOf } from '../../../../shared/poe2/live/played-build'
import { useBuild } from '../build/current-build'
import { useKeptBuilds } from '../build/kept-builds'
import { useLive } from '../live/live-store'
import { useAtlasData } from './atlas-data'
import { isOfAnotherAtlas, withGameLines } from './atlas-from-game'
import { atlasOwner } from './atlas-owner'
import { ofTree } from './atlas-progress'
import type { TreeState } from './atlas-saved'
import { changeByGame, currentAtlas, currentAtlasId, useAtlasStore } from './atlas-store'
import { alikeAtlases, isAtlasInDoubt, resolveAtlas } from './atlas-whose'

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

/** Of two who took the same point, and nobody gave it back in between, the one played before is of
 *  another league. */
function ofOneLeague(players: readonly string[], lines: readonly AtlasHeard[]): readonly string[] {
  const isSame = (one: AtlasHeard, other: AtlasHeard): boolean =>
    one.tree === other.tree && one.point === other.point
  const isBetween = ({ at }: AtlasHeard, one: AtlasHeard, other: AtlasHeard): boolean =>
    (one.at <= at && at <= other.at) || (other.at <= at && at <= one.at)
  const taken: AtlasHeard[] = []
  return players.filter((who) => {
    const mine = lines.filter((line) => line.who === who && line.taken)
    const isApart = mine.some((line) =>
      taken.some(
        (other) =>
          isSame(line, other) &&
          !lines.some(
            (back) =>
              !back.taken &&
              isSame(back, line) &&
              isBetween(back, line, other) &&
              (back.who === who || players.includes(back.who ?? ''))
          )
      )
    )
    taken.push(...(isApart ? [] : mine))
    return !isApart
  })
}

/** The lines that are surely of the Atlas on the screen. */
function linesHere(state: LiveState): readonly AtlasHeard[] {
  const { kept } = useKeptBuilds.getState()
  const builds = buildsOf(currentAtlasId(), kept)
  const all = state.atlas ?? []
  const players = playersOf(builds, kept, state)
  const [only] = kept
  // With one build and nobody else, a line of nobody known can only be of it.
  const isAlone =
    kept.length === 1 &&
    state.characters.length === players.length &&
    state.characters.length <= 1 &&
    only !== undefined
  const here = new Set(ofOneLeague(players, all))
  return all.filter(({ who }) => (who === null ? isAlone : here.has(who)))
}

function follow(): void {
  const { state } = useLive.getState()
  const { atlas, both, pointsRead } = useAtlasData.getState()
  const { build } = useBuild.getState()
  const { kept, others } = useKeptBuilds.getState()
  if (!state?.on || !state.atlas?.length || !atlas || !both || !pointsRead || !build) {
    return
  }
  const store = useAtlasStore.getState()
  const owner = atlasOwner(build)
  // While the app asks whose the points are, only the person answers.
  if (
    !kept.some(
      (one) => one.current && one.owner.exact.some((name) => owner.exact.includes(name))
    ) ||
    isAtlasInDoubt(currentAtlasId()) ||
    alikeAtlases(store, owner, others).length > 0
  ) {
    return
  }
  const now = currentAtlas()
  const lines = linesHere(state)
  const trees = atlas.trees.map((tree) => ({
    tree,
    before: ofTree(now, tree.id),
    lines: lines.filter((line) => line.tree === tree.id)
  }))
  const strangers = new Set(
    trees.flatMap(({ before, lines: own }) =>
      own.flatMap((line) => (isOfAnotherAtlas(before, line, own) ? [line.who] : []))
    )
  )
  const changed = trees.flatMap(({ tree, before, lines: own }): [string, TreeState][] => {
    const after = withGameLines(
      tree,
      before,
      own.filter(({ who }) => !strangers.has(who))
    )
    return after === before ? [] : [[tree.id, after]]
  })
  if (changed.length > 0) {
    changeByGame({ ...now.trees, ...Object.fromEntries(changed) })
  }
}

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
