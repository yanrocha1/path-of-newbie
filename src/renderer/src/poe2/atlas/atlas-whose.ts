import { isAlike, isOfKey, type AtlasOwner } from './atlas-owner'
import type { AtlasAnswers, KeptRoute, TreeState } from './atlas-saved'

// Which of the kept Atlases a build uses, or whether only the person can say.

export type KeptAtlas = {
  /** Whose it is, in words. */
  readonly label: string
  readonly trees: Readonly<Record<string, TreeState>>
  readonly answers: AtlasAnswers
  /** The character's, the last time it was known. */
  readonly level?: number
  /** When the person last changed it. */
  readonly at?: string
  /** The person said it is of another character than the ones alike. */
  readonly isApart?: true
  /** The characters the person said use it, by the ids the live state gives: one league, one Atlas. */
  readonly players?: readonly string[]
  /** Every route made or used for it, the newest last. */
  readonly routes?: readonly KeptRoute[]
  /** The one in use. Its own changes are in `trees` until another takes its place. */
  readonly route?: string
  /** The one used before it; empty when there was no route at all. */
  readonly before?: string
}

type Tieable = Pick<KeptAtlas, 'level' | 'isApart'>

/** What is kept for each build, and the names of the builds each one is of. */
type TiesOf<T extends Tieable> = {
  readonly atlases: Readonly<Record<string, T>>
  readonly of: Readonly<Record<string, string>>
}
type Ties = TiesOf<KeptAtlas>

export const OLD_ID = 'before-builds'
/** Never kept: while the app asks whose Atlas it is, there is none to show or to change. */
const IN_DOUBT = '?'
const NO_TWINS: readonly string[] = []

export const isAtlasInDoubt = (id: string): boolean => id === IN_DOUBT

export const own = <T>(record: Readonly<Record<string, T>>, key: string): T | undefined =>
  Object.hasOwn(record, key) ? record[key] : undefined

/** Whether losing it would lose something the person did. */
export function isUsedAtlas({ trees, answers, routes = [] }: KeptAtlas): boolean {
  return (
    Object.values(trees).some(
      ({ placed, plan, past }) => placed.length > 0 || plan !== null || past.length > 0
    ) ||
    routes.length > 0 ||
    answers.goals.length > 0 ||
    Object.values(answers.profile).some((answer) => answer !== null)
  )
}

function newId(atlases: TiesOf<Tieable>['atlases'], owner: AtlasOwner): string {
  let id = owner.key
  for (let count = 2; own(atlases, id); count += 1) {
    id = `${owner.key}#${count}`
  }
  return id
}

type Resolved = {
  readonly id: string
  readonly twins: readonly string[]
  /** It goes on without asking, and the person can say it is not the same. */
  readonly isGuess?: true
}

const usersOf = ({ of }: Pick<Ties, 'of'>, id: string): readonly string[] =>
  Object.keys(of).filter((name) => of[name] === id)

/** The empty one this character already has, or a new one: empty ones do not pile up. */
export const emptyId = (
  ties: Ties,
  owner: AtlasOwner,
  others: readonly string[] = NO_TWINS
): string => emptyIdOf(ties, owner, isUsedAtlas, others)

/** Tied to another of the kept builds, and not to this one: never taken for its own. */
function isOfOthers(
  { of }: Pick<Ties, 'of'>,
  id: string,
  { exact }: AtlasOwner,
  others: readonly string[]
): boolean {
  const isTied = (name: string): boolean => own(of, name) === id
  return others.some(isTied) && !exact.some(isTied)
}

function emptyIdOf<T extends Tieable>(
  ties: TiesOf<T>,
  owner: AtlasOwner,
  isUsed: (kept: T) => boolean,
  others: readonly string[]
): string {
  const { atlases } = ties
  const had = Object.keys(atlases).find((id) => {
    const users = usersOf(ties, id)
    return (
      !isOfOthers(ties, id, owner, others) &&
      !isUsed(atlases[id]!) &&
      users.length > 0 &&
      users.every((name) => isOfKey(name, owner.key))
    )
  })
  return had ?? newId(atlases, owner)
}

/** Without the empty ones no build needs: only the one on the screen, and those the person set apart. */
export function withoutEmpty<
  T extends Ties & { readonly guessed: Readonly<Record<string, number>> }
>(ties: T, current: string): T {
  const { atlases, of, guessed } = ties
  const kept = Object.entries(atlases).filter(
    ([id, atlas]) =>
      id === current || isUsedAtlas(atlas) || (atlas.isApart && usersOf(ties, id).length > 0)
  )
  const ids = new Set(kept.map(([id]) => id))
  const names = Object.entries(of).filter(([, id]) => ids.has(id))
  const tied = new Set(names.map(([name]) => name))
  return {
    ...ties,
    atlases: Object.fromEntries(kept),
    of: Object.fromEntries(names),
    guessed: Object.fromEntries(Object.entries(guessed).filter(([name]) => tied.has(name)))
  }
}

/**
 * With points at stake, an empty Atlas is never taken for the owner. The only used one of the same
 * class, ascendancy and file name goes on, at a level that did not go down; when only the person can
 * say, `twins` has the ones to ask about. `others`: the names of the other builds the person keeps.
 */
export const resolveAtlas = (
  ties: Ties,
  owner: AtlasOwner | null,
  others: readonly string[] = NO_TWINS
): Resolved => resolveOwned(ties, owner, isUsedAtlas, others)

/** The same rule for anything kept for each build, such as its conversation. */
export function resolveOwned<T extends Tieable>(
  ties: TiesOf<T>,
  owner: AtlasOwner | null,
  isUsed: (kept: T) => boolean,
  others: readonly string[] = NO_TWINS
): Resolved {
  if (!owner) {
    return { id: '', twins: NO_TWINS }
  }
  const { atlases, of } = ties
  const { key, before, level, isNamed } = owner
  const used = Object.keys(atlases).filter((id) => isUsed(atlases[id]!))
  const same = used.filter(
    (id) =>
      usersOf(ties, id).some((name) => isOfKey(name, key)) && !isOfOthers(ties, id, owner, others)
  )
  const sure = owner.exact
    .map((name) => own(of, name))
    .find((id) => id !== undefined && own(atlases, id) !== undefined)
  if (sure !== undefined && (same.length === 0 || used.includes(sure) || atlases[sure]?.isApart)) {
    return { id: sure, twins: NO_TWINS }
  }
  const [only] = same
  if (isNamed && same.length === 1 && only && (atlases[only]?.level ?? Number.NaN) <= level) {
    return { id: only, twins: NO_TWINS, isGuess: true }
  }
  // One that got another ascendancy since is another character.
  const earlier = used.filter((id) => {
    const users = usersOf(ties, id)
    return before !== null && users.length > 0 && users.every((name) => isOfKey(name, before))
  })
  const twins = [...same, ...earlier]
  if (twins.length > 0) {
    return { id: IN_DOUBT, twins }
  }
  if (used.includes(OLD_ID) && usersOf(ties, OLD_ID).length === 0) {
    return { id: OLD_ID, twins: NO_TWINS }
  }
  return {
    id: isNamed ? emptyIdOf(ties, owner, isUsed, others) : newId(atlases, owner),
    twins: NO_TWINS
  }
}

/** The used Atlases of the same class and ascendancy, whatever their files are called, but this one. */
export function othersAlike(
  { atlases, of }: Ties,
  owner: AtlasOwner,
  id: string
): readonly string[] {
  const alike = Object.entries(of).flatMap(([name, used]) =>
    isAlike(name, owner.key) && used !== id ? [used] : []
  )
  return [...new Set(alike)].filter((one) => {
    const atlas = own(atlases, one)
    return atlas !== undefined && isUsedAtlas(atlas)
  })
}

/** The ones to offer while this build's own is still empty. */
export function alikeAtlases(
  ties: Ties,
  owner: AtlasOwner | null,
  others: readonly string[] = NO_TWINS
): readonly string[] {
  const { id } = resolveAtlas(ties, owner, others)
  const mine = own(ties.atlases, id)
  return !owner || isAtlasInDoubt(id) || (mine && (mine.isApart || isUsedAtlas(mine)))
    ? NO_TWINS
    : othersAlike(ties, owner, id)
}
