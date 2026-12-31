import { orderParts, type OrderedPart, type PartFacts } from './build-parts'

/** The person's word for a name that several files have: this one alone, or each at its own level. */
export const pickOnly = (id: string): string => `only ${id}`
export const pickAll = (name: string): string => `all ${name}`
/** The same word when the file it is of came again, with another id. */
export const pickOfNow = (picked: string, nowOf: (id: string) => string): string =>
  picked.startsWith('only ') ? pickOnly(nowOf(picked.slice(5))) : nowOf(picked)

/** An author who changes a phase moves a few points of it; more than this is perhaps another phase. */
const FEW_POINTS = 8
const FEW_OF_ALL = 0.15
export const areAlike = (one: PartFacts, other: PartFacts): boolean =>
  Math.abs(one.points - other.points) <=
  Math.max(FEW_POINTS, Math.max(one.points, other.points) * FEW_OF_ALL)

const nameOf = ({ name, file }: PartFacts): string => `${name}\n${file}`

/** The files that nothing but their points tells apart, fewer points first: phases of a guide that writes
 *  one name in all of them, or versions of one phase. Nobody but the person knows. */
function sharedNames<T extends PartFacts>(parts: readonly T[]): ReadonlyMap<string, readonly T[]> {
  const all = new Map<string, T[]>()
  for (const part of parts.toSorted((a, b) => a.points - b.points)) {
    all.set(nameOf(part), [...(all.get(nameOf(part)) ?? []), part])
  }
  return new Map(
    [...all].filter(
      ([, some]) =>
        new Set(some.flatMap(({ guide }) => guide || [])).size < 2 &&
        some.some((one) => !areAlike(one, some[0]!))
    )
  )
}

export type Phase<T> = { readonly use: T; readonly rest: readonly T[] }
export type NamedPhase<T> = Phase<T> & {
  /** Those of the same name that the person left for this one. */
  readonly left: readonly T[]
  /** The name it shares, for `pickAll`. */
  readonly shared: string | null
}

/** Each phase of a shared name is one of its own, until the person says it is only one of them. */
export function withSharedNames<T extends PartFacts>(
  phases: readonly Phase<T>[],
  picked: readonly string[]
): readonly NamedPhase<T>[] {
  const shared = sharedNames(phases.map(({ use }) => use))
  const isOf = ({ use, rest }: Phase<T>, word: string): boolean =>
    [use, ...rest].some(({ id }) => word === pickOnly(id))
  return phases.flatMap((phase): NamedPhase<T>[] => {
    const name = nameOf(phase.use)
    if (!shared.has(name)) {
      return [{ ...phase, left: [], shared: null }]
    }
    const those = phases.filter(({ use }) => nameOf(use) === name)
    const word = picked.findLast(
      (one) => one === pickAll(name) || those.some((other) => isOf(other, one))
    )
    if (word === undefined || word === pickAll(name)) {
      return [{ ...phase, left: [], shared: name }]
    }
    const left = those.filter((one) => one !== phase).flatMap(({ use, rest }) => [use, ...rest])
    return isOf(phase, word) ? [{ ...phase, left, shared: name }] : []
  })
}

/** As `orderParts`, and those of a shared name each at the level its points tell: the name says when only
 *  the first of them begins. */
export function orderNamed<T extends PartFacts>(
  parts: readonly T[],
  isSaid: (id: string) => boolean
): readonly OrderedPart<T>[] {
  const later = new Set(
    [...sharedNames(parts).values()].flatMap(([, ...rest]) =>
      rest.filter(({ id, fileLevel }) => !isSaid(id) && (fileLevel ?? 1) === 1)
    )
  )
  const first = orderParts(parts.filter((one) => !later.has(one)))
  if (later.size === 0) {
    return first
  }
  const known = new Map(first.map(({ id, level }) => [id, level]))
  const guessed = orderParts(
    parts.map((one): PartFacts =>
      later.has(one)
        ? { ...one, name: '', file: '', fileLevel: null, nameLevel: null }
        : { ...one, fileLevel: known.get(one.id)!, nameLevel: null }
    )
  )
  const levels = new Map(guessed.map(({ id, level }) => [id, level]))
  return [
    ...first,
    ...[...later].map((one) => ({
      ...one,
      level: levels.get(one.id)!,
      by: 'points' as const,
      isSure: false
    }))
  ].toSorted((a, b) => a.level - b.level)
}
