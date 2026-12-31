import type { LevelingActId } from '../../../shared/poe2/leveling/leveling-types'
import { areaOf } from './area-lines'
import type { CampaignSign } from './campaign-signs'

type Source = {
  /** In the campaign table. */
  readonly id: string
  readonly act: LevelingActId
  /** The game's codes of where it is. */
  readonly areas: readonly string[]
  /** What gives it falls right there. Otherwise somebody gives it, and the place alone proves nothing. */
  readonly isThere: boolean
  /** No book that can be kept and used somewhere else. */
  readonly isUsedThere?: boolean
}

/** The campaign's rewards of points, from `docs/path-of-newbie/campanha.json`. The last point, of the
 *  endgame, comes in a line nobody saw yet. */
const SOURCES: readonly Source[] = [
  { id: 'a1-pontos-1', act: 1, areas: ['G1_11'], isThere: true },
  { id: 'a1-pontos-2', act: 1, areas: ['G1_13_1'], isThere: false },
  { id: 'a2-pontos-1', act: 2, areas: ['G2_4_1'], isThere: true },
  { id: 'a2-pontos-2', act: 2, areas: ['G2_8', 'G2_8a'], isThere: false },
  { id: 'a3-pontos-1', act: 3, areas: ['G3_3'], isThere: true },
  { id: 'a3-pontos-2', act: 3, areas: ['G3_16'], isThere: true, isUsedThere: true },
  { id: 'a4-pontos-1', act: 4, areas: ['G4_2_2'], isThere: false },
  { id: 'a4-pontos-2', act: 4, areas: ['G4_4_3'], isThere: true },
  { id: 'a5-pontos-1', act: 5, areas: ['G5_6'], isThere: false },
  { id: 'a5-pontos-2', act: 5, areas: ['G5_4'], isThere: true },
  { id: 'a6-pontos-1', act: 6, areas: ['G6_5'], isThere: true },
  { id: 'a6-pontos-2', act: 6, areas: ['G6_6_1', 'G6_6_2', 'G_Endgame_Town'], isThere: false }
]

const PLACES = new Set(SOURCES.flatMap(({ areas }) => areas))
export const isPointPlace = (code: string): boolean => PLACES.has(code)

type Known = {
  /** Something of this character is missing in the log, so nothing can be ruled out. */
  readonly isCut: boolean
  /** The furthest act they got to. */
  readonly act: LevelingActId | null
  /** Places somebody went to, and nobody can say who. */
  readonly lost: ReadonlySet<string>
}

export const isPointReward = (reward: string): boolean => SOURCES.some(({ id }) => id === reward)

/** The rewards one character surely took, by the place or because it can be no other, and those it surely
 *  did not: neither says anything of the rest. */
export function pointsBySigns(
  signs: readonly CampaignSign[],
  { isCut, act, lost }: Known
): { readonly taken: readonly string[]; readonly absent: readonly string[] } {
  const been = new Set(lost)
  /** Where a book they may still carry is from: whoever uses one uses all they have. */
  let carried = new Set(lost)
  let hasUsed = false
  const taken = new Set<string>()
  const open: (readonly string[])[] = []
  for (const { is, area } of signs) {
    if (is === 'place' && area) {
      been.add(area)
      carried = hasUsed ? new Set() : carried
      carried.add(area)
      hasUsed = false
    } else if (is === 'points') {
      const untaken = SOURCES.filter(({ id }) => !taken.has(id))
      const here = untaken.find(({ areas, isThere }) => isThere && areas.includes(area ?? ''))
      const could = untaken.filter((one) =>
        isCut ? one.act <= (act ?? 7) : one.areas.some((code) => been.has(code))
      )
      const books = untaken.filter(
        (one) => one !== here && !one.isUsedThere && one.areas.some((code) => carried.has(code))
      )
      hasUsed = true
      if (here && books.length === 0) {
        taken.add(here.id)
      } else {
        open.push((here ? [here, ...books] : could).map(({ id }) => id))
      }
    }
  }
  settle(open, taken)
  const doubtful = new Set(open.flat())
  // The line is read only in English: who went there and has none may play in another language.
  const isRead = open.length + taken.size > 0
  const absent = SOURCES.filter(
    ({ id, areas }) =>
      !isCut &&
      !taken.has(id) &&
      !doubtful.has(id) &&
      (isRead || !areas.some((code) => been.has(code)))
  )
  return { taken: [...taken], absent: absent.map(({ id }) => id) }
}

export const takenBySigns = (...asked: Parameters<typeof pointsBySigns>): readonly string[] =>
  pointsBySigns(...asked).taken

/** Where a trial is: an achievement of one that comes anywhere else proves nothing. */
const TRIAL = /^(?:G2_13|G3_10|Sanctum_)/

/** How many trials the character surely passed. */
export const trialsBySigns = (signs: readonly CampaignSign[]): number =>
  Math.max(0, ...signs.map((one) => (one.is === 'trial' && TRIAL.test(one.area ?? '') ? one.n : 0)))

/** The furthest act, counting the one that just ended in it. */
export function actBySigns(
  signs: readonly CampaignSign[],
  act: LevelingActId | null
): LevelingActId | null {
  const isOver = signs.some(
    (one) => one.is === 'act' && one.n === act && areaOf(one.area ?? '', 0, one.at)?.act === act
  )
  return act !== null && isOver ? ((act + 1) as LevelingActId) : act
}

/** As many times received as there are rewards it can be of: all of them were. */
function settle(open: readonly (readonly string[])[], taken: Set<string>): void {
  const isDone = open.map(() => false)
  for (let isMore = true; isMore;) {
    isMore = false
    const left = open.map((ids) => ids.filter((id) => !taken.has(id)))
    for (const [at, ids] of left.entries()) {
      const same = left.flatMap((other, one) =>
        !isDone[one] && other.length > 0 && other.every((id) => ids.includes(id)) ? [one] : []
      )
      if (!isDone[at] && ids.length > 0 && same.length === ids.length) {
        ids.forEach((id) => taken.add(id))
        same.forEach((one) => (isDone[one] = true))
        isMore = true
        break
      }
    }
  }
}
