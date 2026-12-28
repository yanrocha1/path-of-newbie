import type { AtlasHeard, LiveOption } from '../../../../shared/poe2/live'
import { mayHaveAtlas } from '../../../../shared/poe2/live/endgame-level'
import { buildOf } from '../../../../shared/poe2/live/played-build'
import { useBuild } from '../build/current-build'
import { useKeptBuilds } from '../build/kept-builds'
import { useLive } from '../live/live-store'
import { useAtlasData } from './atlas-data'
import { linesFollowed, withGameLines } from './atlas-from-game'
import { atlasOwner } from './atlas-owner'
import { ofTree } from './atlas-progress'
import type { TreeState } from './atlas-saved'
import { changeByGame, currentAtlas, currentAtlasId, useAtlasStore } from './atlas-store'
import { resolveAtlas, type KeptAtlas } from './atlas-whose'
import { tellLeague } from './game-in-atlas'
import { leagueOf, withProven } from './one-league'

type Atlases = Readonly<Record<string, KeptAtlas>>

/** What the log says, and what it said of whoever is no longer in it. */
function linesOf(atlases: Atlases, heard: readonly AtlasHeard[]): readonly AtlasHeard[] {
  const momentOf = ({ tree, point, at }: AtlasHeard): string => `${tree} ${point} ${at}`
  const told = new Set(heard.map(momentOf))
  const inLog = new Set(heard.map(({ who }) => who))
  const took = new Set(heard.flatMap((line) => (line.taken ? [`${line.who} ${line.point}`] : [])))
  const followed = Object.values(atlases).flatMap(({ trees }) =>
    Object.entries(trees).flatMap(([tree, state]) => linesFollowed(tree, state))
  )
  return [
    ...heard,
    ...followed.filter(
      (line) =>
        !told.has(momentOf(line)) &&
        // Until 0.8 the way to a point was put here as taken by whoever took that one.
        !(line.taken && inLog.has(line.who) && !took.has(`${line.who} ${line.point}`))
    )
  ]
}

type Homes = {
  readonly homes: ReadonlyMap<string, string>
  /** Who plays the build on the screen, the last one first. */
  readonly onScreen: readonly string[]
}

/** Which Atlas each character plays with, where that is known. */
function homesOf(
  atlases: Atlases,
  characters: readonly LiveOption[],
  lines: readonly AtlasHeard[]
): Homes {
  const { kept } = useKeptBuilds.getState()
  const store = useAtlasStore.getState()
  const homes = new Map<string, string>()
  const onScreen: string[] = []
  const settle = (who: string, id: string): void => {
    if (!homes.has(who)) {
      homes.set(who, id)
    }
  }
  for (const one of characters) {
    const played = buildOf(one, kept, characters)
    if (played.is === 'build') {
      const { build } = played
      const others = kept.flatMap(({ id, owner }) => (id === build.id ? [] : owner.exact))
      settle(one.id, build.current ? currentAtlasId() : resolveAtlas(store, build.owner, others).id)
      if (build.current) {
        onScreen.push(one.id)
      }
    }
  }
  for (const [id, { players = [] }] of Object.entries(atlases)) {
    players.forEach((who) => settle(who, id))
  }
  const known = new Set(characters.map(({ id }) => id))
  const others = new Set(lines.flatMap(({ who }) => (who === null || known.has(who) ? [] : [who])))
  for (const [id, { trees, isOtherLeague }] of Object.entries(atlases)) {
    const here = Object.entries(trees).flatMap(([tree, state]) => linesFollowed(tree, state))
    if (!isOtherLeague) {
      here.forEach(({ who }) => who !== null && others.has(who) && settle(who, id))
    }
  }
  return { homes, onScreen }
}

/** Until 0.10.1 nobody wrote when the route was chosen. */
const chosenAt = (atlas: KeptAtlas | undefined): string => atlas?.routeAt ?? atlas?.at ?? ''

/** Reads whose the Atlas on the screen is and tells it. Gives the characters of its league, and the others. */
function readLeague(
  characters: readonly LiveOption[],
  lines: readonly AtlasHeard[]
): { readonly league: readonly string[]; readonly strangers: readonly string[] } {
  const { atlases, apart = {} } = useAtlasStore.getState()
  const id = currentAtlasId()
  const now = atlases[id]
  const { homes, onScreen } = homesOf(atlases, characters, lines)
  // The one played last first, and then those the log no longer tells of.
  const everyone = [
    ...new Set([
      ...characters.map((one) => one.id),
      ...lines.toSorted((a, b) => b.at.localeCompare(a.at)).flatMap(({ who }) => who ?? []),
      ...homes.keys()
    ])
  ]
  const isOther = (one: string | undefined): boolean =>
    one !== undefined && atlases[one]?.isOtherLeague === true
  const here = everyone.filter((who) => homes.get(who) === id)
  const able = isOther(id) ? here : everyone.filter((who) => !isOther(homes.get(who)))
  // With nobody known to play this build, it is of the league played last.
  const first = onScreen[0] ?? here[0] ?? able[0]
  const said = Object.values(atlases).flatMap(({ players = [], isOtherLeague }) =>
    !isOtherLeague && first !== undefined && players.includes(first) ? players : []
  )
  const sure = first === undefined ? [] : [first, ...(isOther(id) ? [] : said)]
  const isApart = (a: string, b: string): boolean =>
    apart[a]?.includes(b) === true || apart[b]?.includes(a) === true
  const known = [...new Set(sure)].filter((who) => able.includes(who))
  const trees = useAtlasData.getState().atlas?.trees ?? []
  const league = leagueOf(known, able, lines, isApart, trees)
  const others = Object.keys(atlases)
    .filter((one) => {
      const player = everyone.find((who) => homes.get(who) === one)
      const isOfLeague = player === undefined || league.includes(player)
      return one !== id && !isOther(id) && !isOther(one) && isOfLeague
    })
    .toSorted((a, b) => chosenAt(atlases[b]).localeCompare(chosenAt(atlases[a])))
  const strangers = everyone.filter((who) => !league.includes(who))
  const mine = first === undefined || homes.get(first) !== id ? [] : [first]
  const hasTaken = (all: readonly string[]): boolean =>
    lines.some(({ who, taken }) => taken && who !== null && all.includes(who))
  const isMarked = others.some((one) =>
    Object.values(atlases[one]!.trees).some(({ placed }) => placed.length > 0)
  )
  const isShared = isMarked || hasTaken(league.filter((who) => !mine.includes(who)))
  tellLeague({
    id,
    others,
    mine,
    strangers,
    last: leagueOf(strangers.slice(0, 1), strangers, lines, isApart, trees),
    isShared,
    isAlone: now?.isOtherLeague === true || (!isShared && hasTaken(strangers))
  })
  return { league, strangers }
}

function follow(): void {
  const { state } = useLive.getState()
  const { atlas, both, pointsRead } = useAtlasData.getState()
  const { build } = useBuild.getState()
  const { kept } = useKeptBuilds.getState()
  const owner = build && atlasOwner(build)
  const isKept = kept.some(
    (one) => one.current && one.owner.exact.some((name) => owner?.exact.includes(name))
  )
  if (!pointsRead || !isKept) {
    tellLeague()
    return
  }
  const characters = state?.on ? state.characters : []
  const heard = state?.on ? (state.atlas ?? []) : []
  const { atlases, apart } = useAtlasStore.getState()
  const all = linesOf(atlases, heard)
  const { league, strangers } = readLeague(characters, all)
  if (heard.length === 0 || !atlas || !both) {
    return
  }
  const endgame = characters.filter(({ level }) => mayHaveAtlas(level))
  // A line of nobody known can only be of one of these.
  const isOfAll =
    (endgame.length > 0 || kept.length === 1) && endgame.every(({ id }) => league.includes(id))
  const lines = heard.filter(({ who }) => (who === null ? isOfAll : league.includes(who)))
  const now = currentAtlas()
  const changed = atlas.trees.flatMap((tree): [string, TreeState][] => {
    const before = ofTree(now, tree.id)
    const after = withGameLines(
      tree,
      before,
      lines.filter((line) => line.tree === tree.id)
    )
    return after === before ? [] : [[tree.id, after]]
  })
  if (changed.length > 0) {
    // One Atlas remembers only the last line of each point, and the log may be deleted.
    const proven = withProven(apart, league, strangers, all)
    changeByGame({ ...now.trees, ...Object.fromEntries(changed) }, proven)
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
