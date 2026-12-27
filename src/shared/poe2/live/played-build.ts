import type { Poe2KeptBuild } from '../build'
import { classNameId, type ClassNameId } from '../class-names'
import { baseClassOf } from './game-class-names'
import type { LiveOption, LiveState } from './live-state'

type Kept = Pick<
  Poe2KeptBuild,
  'id' | 'current' | 'className' | 'ascendancy' | 'characters' | 'refused'
>

/** Which build the person is playing. */
export type PlayedBuild<Build extends Kept = Poe2KeptBuild> =
  /** The game tells of nobody: only the build on the screens is known. */
  | { readonly is: 'open' }
  | { readonly is: 'which-character'; readonly among: readonly LiveOption[] }
  | { readonly is: 'build'; readonly character: LiveOption; readonly build: Build }
  | {
      readonly is: 'which-build'
      readonly character: LiveOption
      readonly among: readonly Build[]
    }
  | { readonly is: 'no-build'; readonly character: LiveOption }
  /** The person said it, or put it on the screens after all the game showed, of a character the game told
   *  nothing of. */
  | { readonly is: 'said'; readonly build: Build }

/** The class of a build as the game names a character's: the ascendancy, once there is one. */
export const classOfBuild = ({
  className,
  ascendancy
}: Pick<Poe2KeptBuild, 'className' | 'ascendancy'>): ClassNameId | null =>
  classNameId(ascendancy) ?? classNameId(className)

const baseOf = ({ className }: Kept): ClassNameId | null => {
  const id = classNameId(className)
  return id && baseClassOf(id)
}

/** Whether a character may become this build: before the first ascendancy, it may be any of its class. */
function mayBe(build: Kept, className: ClassNameId): boolean {
  const base = baseClassOf(className)
  const ascended = classNameId(build.ascendancy)
  return baseOf(build) === base && (className === base || !ascended || ascended === className)
}

/** The build of one character: the one the person said, or the only one its class goes with. */
export function buildOf<Build extends Kept>(
  character: LiveOption,
  kept: readonly Build[],
  characters: readonly LiveOption[]
): Exclude<PlayedBuild<Build>, { is: 'open' | 'which-character' | 'said' }> {
  const { id, className } = character
  const linked = kept.find((one) => one.characters.includes(id))
  if (linked) {
    return { is: 'build', character, build: linked }
  }
  const open = kept.filter(({ refused }) => !refused.includes(id))
  const ofClass = className
    ? open.filter((one) => baseOf(one) === baseClassOf(className))
    : // Of a class not known yet, any of them; the only one there is needs no question.
      open
  const isOfOther = (one: Build): boolean =>
    characters.some((other) => other.id !== id && one.characters.includes(other.id))
  const free = ofClass.filter(
    (one) => (className === null || mayBe(one, className)) && !isOfOther(one)
  )
  const [only] = free
  return only && free.length === 1
    ? { is: 'build', character, build: only }
    : ofClass.length > 0
      ? { is: 'which-build', character, among: free.length > 0 ? free : ofClass }
      : { is: 'no-build', character }
}

/** The character this build is played with: the one shown, before any other it goes as well with.
 *  `isKnown`: its build is this one without asking. */
export function characterOfBuild(
  build: string,
  kept: readonly Kept[],
  characters: readonly LiveOption[]
): { readonly character: string; readonly isKnown: boolean } | null {
  const own = kept.find(({ id }) => id === build)
  const [shown] = characters
  if (!own || !shown) {
    return null
  }
  const whose = characters.map((one) => ({ one, who: buildOf(one, kept, characters) }))
  const isOf = ({ who }: (typeof whose)[number]): boolean =>
    who.is === 'build' && who.build.id === build
  const linked = whose.filter(isOf).find(({ one }) => own.characters.includes(one.id))
  const known = isOf(whose[0]!) ? whose[0] : linked
  const fits =
    !own.refused.includes(shown.id) && (shown.className === null || mayBe(own, shown.className))
  if (known || !fits) {
    const found = known ?? whose.find(isOf)
    const asked = whose.find(
      ({ who }) => who.is === 'which-build' && who.among.some(({ id }) => id === build)
    )
    // One that has another build may be on this one now: the options come with the last played first.
    const other = characters.find(
      ({ id, className }) =>
        className !== null && !own.refused.includes(id) && mayBe(own, className)
    )
    return found
      ? { character: found.one.id, isKnown: true }
      : asked || other
        ? { character: (asked?.one ?? other)!.id, isKnown: false }
        : null
  }
  return { character: shown.id, isKnown: false }
}

/** The one place that says which kept build is being played: who plays comes from the game alone, and
 *  the links from the list of builds. */
export function playedBuild<Build extends Kept>(
  state: LiveState | null,
  kept: readonly Build[]
): PlayedBuild<Build> {
  const { on, character, characters = [], question, saidBuild } = state ?? {}
  const said = kept.find(({ id }) => id === saidBuild)
  const [shown] = characters
  if (on && said) {
    return character && shown
      ? { is: 'build', character: shown, build: said }
      : { is: 'said', build: said }
  }
  if (!on || !shown) {
    return { is: 'open' }
  }
  const among = question?.options ?? (character ? [shown] : characters)
  const [first, ...others] = among.map((one) => buildOf(one, kept, characters))
  const isOne =
    first?.is === 'build' &&
    others.every((one) => one.is === 'build' && one.build.id === first.build.id)
  return first && (others.length === 0 || isOne) ? first : { is: 'which-character', among }
}
