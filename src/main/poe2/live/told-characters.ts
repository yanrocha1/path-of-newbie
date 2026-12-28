import type { Known, Thread } from './character-thread'
import type { PassivePoints } from './passive-points'
import type { LiveAnswers, LiveDoubt, RebuiltCharacter } from './rebuilt'

/** A character first heard of later than this has points the log did not tell. */
const FIRST_LEVELS = 5
const VOTES_TO_ASK = 3

/** Every level gives a point, and the campaign gives more. Fewer than the levels give, in a log that
 *  begins after the second level, are the ones it does not tell. What was just earned may be unspent. */
function lacksPoints(thread: Thread, owner: Known | undefined): boolean {
  return (
    owner !== undefined &&
    owner.first > 2 &&
    !thread.isWhole &&
    thread.taken.size < owner.level - (owner.at > thread.at ? 2 : 1)
  )
}

/** The one person of the whole log, when it lacks this character's first points: one level is not
 *  enough to be sure, but without it the whole build would stand in for them. */
export function onlyOne(thread: Thread, people: ReadonlyMap<string, Known>): string | null {
  const [who, ...others] = people.keys()
  return thread.start === null && who !== undefined && others.length === 0 && thread.votes.has(who)
    ? who
    : null
}

/** The log went from one level to one far above, as when the person plays on another PC: fewer points
 *  came since than levels were gained. */
const lacksSinceLeap = (thread: Thread, owner: Known): boolean =>
  thread.leap !== null &&
  thread.taken.size - thread.leap.size <
    owner.level - thread.leap.level - (owner.at > thread.at ? 1 : 0)

/** Whether the points of the thread are now as many as the levels gave. */
export function caughtUp(thread: Thread, owner: Known | undefined): void {
  if (!owner) {
    return
  }
  thread.isWhole ||= thread.taken.size >= owner.level - 1
  if (!lacksSinceLeap(thread, owner)) {
    thread.leap = null
  }
}

/** Whether the log tells every level of theirs, one by one: what the campaign gave is then all there. */
export const isFollowed = (levels: readonly { readonly level: number }[]): boolean =>
  levels.length > 0 &&
  levels[0]!.level <= 2 &&
  levels.every(({ level }, at) => level <= (levels[at - 1]?.level ?? level) + 1)

export function characterOf(
  thread: Thread,
  owner: Known | undefined,
  points: PassivePoints
): RebuiltCharacter {
  const ascendancy = [...thread.taken]
    .map((id) => points.byId.get(id)?.ascendancy ?? null)
    .find((id) => id !== null)
  return {
    key: thread.key,
    className: ascendancy ?? owner?.className ?? null,
    level: owner?.level ?? null,
    taken: [...thread.taken],
    gone: [...thread.gone],
    moves: thread.moves,
    missing:
      thread.start === null || (owner?.first ?? 0) > FIRST_LEVELS
        ? 'beginning'
        : thread.isPartial ||
            thread.isUnsure ||
            lacksPoints(thread, owner) ||
            (owner !== undefined && lacksSinceLeap(thread, owner))
          ? 'middle'
          : null,
    at: owner && owner.at > thread.at ? owner.at : thread.at
  }
}

/** Of one heard of only now, who reached a level right before its points helps the person to tell. */
export const likelyOwner = (
  thread: Thread,
  people: ReadonlyMap<string, Known>
): Known | undefined =>
  thread.votes.size === 1 ? people.get([...thread.votes.keys()][0]!) : undefined

/** What the person chose by themselves is kept by the last line there was: a later one counts more. */
const PICK = 'since/'
export const pickAfter = (at: string): string => `${PICK}${at}`
export const picksOf = ({ characters }: LiveAnswers): { at: string; key: string }[] =>
  Object.entries(characters)
    .filter(([id]) => id.startsWith(PICK))
    .map(([id, key]) => ({ at: id.slice(PICK.length), key }))
    .sort((a, b) => a.at.localeCompare(b.at))

/** Which of these characters it is. */
export const characterDoubt = (
  id: string,
  isSwitch: boolean,
  those: readonly RebuiltCharacter[]
): LiveDoubt => ({
  about: 'characters',
  id,
  isSwitch,
  options: those.map(({ key, className, level, taken }) => ({
    key,
    className,
    level,
    points: taken.length
  }))
})

/** Which of those who reached a level beside it this character is, once there is something to ask. */
export function ownerDoubt(thread: Thread, people: ReadonlyMap<string, Known>): LiveDoubt | null {
  const votes = [...thread.votes]
  if (votes.reduce((sum, [, count]) => sum + count, 0) < VOTES_TO_ASK) {
    return null
  }
  const options = votes.flatMap(([who]) => {
    const known = people.get(who)
    return known ? [{ key: who, className: known.className, level: known.level, points: null }] : []
  })
  // Names are not kept, so nobody could tell two alike apart. The next level makes them differ.
  if (new Set(options.map((one) => `${one.className}/${one.level}`)).size < options.length) {
    return null
  }
  return { about: 'owners', id: thread.key, isSwitch: false, options }
}

/** Those who may be the person: whom the points go with, whom they said, and who began again. */
export const peopleOf = (
  threads: Iterable<Thread>,
  owners: LiveAnswers['owners'],
  begunAgain: Iterable<string>
): ReadonlySet<string> =>
  new Set([
    ...Object.values(owners),
    ...begunAgain,
    ...[...threads].flatMap(({ votes }) => [...votes.keys()])
  ])
