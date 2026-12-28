import {
  isAtlasPoint,
  onlyWayTo,
  planSteps,
  type AtlasGraph,
  type AtlasPlan
} from '../../../../shared/poe2/atlas'
import type { AtlasHeard } from '../../../../shared/poe2/live'
import type { AtlasProgress, TreeState } from './atlas-saved'

// The game's log over what the person marked. Each point remembers the last line followed, so an old
// line never comes back over what the person did after it, nor when the log is deleted. What starts
// with TAKEN was put or confirmed by the game, and only that can the game take out.

const TAKEN = '+'
/** Taken, and a route made after it asks which option: the person says it. */
const ASKED = '='
const GIVEN = '-'

type Followed = { readonly mark: string; readonly at: string; readonly who: string }

function followedOf(state: TreeState, point: number): Followed | null {
  const kept = state.game && Object.hasOwn(state.game, point) ? state.game[point] : undefined
  const [, mark = '', at = '', who = ''] = /^([+=-])([^|]*)\|(.*)$/.exec(kept ?? '') ?? []
  return mark ? { mark, at, who } : null
}

/** The placed points whose option nobody told, as the game never says it. */
export const toldByGame = (state: TreeState): readonly number[] =>
  state.placed.filter((point) => followedOf(state, point)?.mark === TAKEN)

/** A route just made may ask the option of a point the game marked: then it is waited for. */
export function optionsAsked(
  game: Readonly<Record<string, string>>,
  plan: AtlasPlan | null
): Readonly<Record<string, string>> {
  const asked = new Set(
    planSteps(plan).flatMap(({ point, option }) => (option === undefined ? [] : [String(point)]))
  )
  return Object.fromEntries(
    Object.entries(game).map(([point, kept]) => [
      point,
      asked.has(point) && kept.startsWith(TAKEN) ? `${ASKED}${kept.slice(1)}` : kept
    ])
  )
}

/** Two states of one Atlas: the newest line of each point, and the points it says are out. One the person
 *  marked by themself stays. */
export function newerOf(
  one: TreeState,
  other: TreeState
): {
  readonly game: Readonly<Record<string, string>>
  readonly isOut: (point: number) => boolean
} {
  const game = { ...one.game }
  for (const [point, kept] of Object.entries(other.game ?? {})) {
    if ((followedOf(other, Number(point))?.at ?? '') > (followedOf(one, Number(point))?.at ?? '')) {
      game[point] = kept
    }
  }
  const isByHand = (state: TreeState, point: number): boolean =>
    state.placed.includes(point) && (followedOf(state, point)?.mark ?? GIVEN) === GIVEN
  return {
    game,
    isOut: (point) =>
      game[point]?.startsWith(GIVEN) === true && !isByHand(one, point) && !isByHand(other, point)
  }
}

const isNews = (followed: Followed | null, { at, taken }: AtlasHeard): boolean =>
  !followed || at > followed.at || (at === followed.at && taken === (followed.mark === GIVEN))

/** Put here as the way to another point: whose it is was never known. Older files say the other's. */
const wasSupposed = (who: string, point: number, lines: readonly AtlasHeard[]): boolean => {
  const own = lines.filter((line) => line.who === who)
  return own.length > 0 && !own.some((line) => line.taken && line.point === point)
}

/** Nobody takes twice a point never given back: then it is the Atlas of another league. */
export const isOfAnotherAtlas = (
  state: TreeState,
  line: AtlasHeard,
  lines: readonly AtlasHeard[]
): boolean => {
  const followed = followedOf(state, line.point)
  return (
    line.taken &&
    line.who !== null &&
    followed !== null &&
    followed.mark !== GIVEN &&
    followed.who !== '' &&
    followed.who !== line.who &&
    !wasSupposed(followed.who, line.point, lines) &&
    line.at > followed.at &&
    state.placed.includes(line.point) &&
    !lines.some(
      ({ point, taken, at }) => point === line.point && !taken && at >= followed.at && at <= line.at
    )
  )
}

/** One tree with what the log says of it, in its order; the same state when it says nothing new. `held`:
 *  the points of another character, and no way through them is put here. */
export function withGameLines(
  tree: AtlasGraph,
  state: TreeState,
  lines: readonly AtlasHeard[],
  held: readonly number[] = []
): TreeState {
  const game: Record<string, string> = { ...state.game }
  const put = new Map<number, string>()
  const gone = new Set<number>()
  const hadPlaced = new Set(state.placed)
  for (const line of lines) {
    const { point, taken, at, who } = line
    const followed = followedOf({ ...state, game }, point)
    if (!isAtlasPoint(tree, point) || !isNews(followed, line)) {
      continue
    }
    const from = `${at}|${who ?? ''}`
    if (taken) {
      game[point] = `${followed?.mark === ASKED ? ASKED : TAKEN}${from}`
      put.set(point, from)
      gone.delete(point)
    } else if (followed && followed.mark !== GIVEN) {
      game[point] = `${GIVEN}${from}`
      put.delete(point)
      // One the person had marked by themself may be from after all of this.
      if (followedOf(state, point) || !hadPlaced.has(point)) {
        gone.add(point)
      }
    }
  }
  if (String(Object.entries(game)) === String(Object.entries(state.game ?? {}))) {
    return state
  }

  const without = (points: readonly number[]): readonly number[] =>
    points.filter((point) => !gone.has(point))
  let placed = [...new Set([...without(state.placed), ...put.keys()])]
  const given = Object.keys(game).filter((point) => game[point]!.startsWith(GIVEN))
  const barred = new Set([
    ...given.map(Number),
    ...lines.flatMap(({ point, taken }) => (taken ? [] : [point]))
  ])
  // A cut log tells of a point and not of the ones before it. One may open the only way to another.
  for (let waiting = [...put]; waiting.length > 0;) {
    const still = waiting.filter(([point, from]) => {
      const way = onlyWayTo(tree, placed, point, barred)
      if (!way || way.some((id) => held.includes(id))) {
        return true
      }
      placed = placed.toSpliced(placed.indexOf(point), 0, ...way)
      const [at = ''] = from.split('|')
      for (const id of way) {
        // What the log itself said of it later is never put back in time.
        if ((followedOf({ ...state, game }, id)?.at ?? '') < at) {
          game[id] = `${TAKEN}${at}|`
        }
        put.set(id, from)
      }
      return false
    })
    if (still.length === waiting.length) {
      break
    }
    waiting = still
  }

  const options = Object.fromEntries(
    Object.entries(state.options).filter(([point]) => !gone.has(Number(point)))
  )
  // Undoing takes back what the person did, never what the game said.
  const past = state.past.map((change): Partial<AtlasProgress> =>
    change.placed
      ? { ...change, placed: [...new Set([...without(change.placed), ...put.keys()])] }
      : change
  )
  return { ...state, placed, options, past, game }
}
