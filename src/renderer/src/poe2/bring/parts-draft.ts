import {
  areAlike,
  differ,
  MOST_PARTS,
  orderNamed,
  sameLevelParts,
  titleOfGuide,
  withOwnNames,
  type LaidPart,
  type OrderedPart,
  type PartFacts,
  type Poe2KeptPart
} from '../../../../shared/poe2/build'

/** A phase in the list the person looks over, before the build is made of it. */
export type DraftPart = OrderedPart & {
  readonly used: boolean
  /** The kept build it is inside now; null for a file that just came. */
  readonly from: string | null
}

/** The site gives a second download of a file a number after its name. */
const fileOf = ({ file }: PartFacts): string => file.replace(/\s*\(\d+\)$/, '')

/** The newer file of a phase the build has. Two guides may give a phase the same name, and a guide may
 *  write its own name in all of its files: those stay beside each other. */
const isAgainOf = (old: PartFacts, came: PartFacts): boolean =>
  old.id === came.id ||
  (old.mark !== undefined && old.mark === came.mark) ||
  ((old.name === came.name || old.name === old.file) &&
    fileOf(old) === fileOf(came) &&
    !differ(old.guide, came.guide) &&
    !differ(old.className, came.className) &&
    ((old.guide !== '' && old.guide === came.guide && areAlike(old, came)) ||
      old.points === came.points))

/** Both say what they bring, and it is not the same. */
const isOtherVersion = (old: PartFacts, came: PartFacts): boolean =>
  old.mark !== undefined && came.mark !== undefined && old.mark !== came.mark
/** The one that came was made before the one there is. */
const isOlder = (came: PartFacts, old: PartFacts): boolean =>
  isOtherVersion(old, came) && (came.made ?? Infinity) < (old.made ?? 0)

/** Phases of more than one guide: no name nor number of theirs was made to fit the other's. */
export const isOfManyGuides = (parts: readonly PartFacts[]): boolean =>
  new Set(parts.flatMap(({ guide }) => guide || [])).size > 1

/** The guide of a phase, for a list of several guides where its own name does not say it. */
export function guideBeside({ name, guide }: PartFacts, parts: readonly PartFacts[]): string {
  const title = isOfManyGuides(parts) ? titleOfGuide(guide) : ''
  return name.toLowerCase().includes(title.toLowerCase()) ? '' : title
}

type KeptInside = Poe2KeptPart & Pick<DraftPart, 'from'> & Partial<Pick<DraftPart, 'isSure'>>

/** The phases there were, at the levels they had, and the new ones among them. Of two versions of one
 *  the newest is in use, at the level the person gave it, and the other stays beside it. */
export function draftWith(
  kept: readonly KeptInside[],
  came: readonly PartFacts[]
): readonly DraftPart[] {
  const pairs = came.flatMap((one) => {
    const old = kept
      .toSorted((a, b) => Number(b.used) - Number(a.used))
      .find((other) => isAgainOf(other, one))
    return old && isOtherVersion(old, one) ? [{ one, old, isLate: isOlder(one, old) }] : []
  })
  const late = new Set(pairs.flatMap(({ one, isLate }) => (isLate ? [one] : [])))
  const draft = withNew(
    kept,
    came.filter((one) => !late.has(one))
  )
  const beside = pairs.flatMap(({ one, old, isLate }): DraftPart[] => {
    const [use, other, from] = isLate ? [old, one, null] : [one, old, old.from]
    const inUse = draft.find(({ id }) => id === use.id)
    return inUse
      ? [
          {
            ...other,
            name: inUse.name,
            level: inUse.level,
            by: inUse.by,
            isSure: true,
            used: false,
            from
          }
        ]
      : []
  })
  return draft.length + beside.length > MOST_PARTS ? draft : [...draft, ...beside].toSorted(inTurn)
}

const inTurn = (a: DraftPart, b: DraftPart): number =>
  a.level - b.level || Number(b.used) - Number(a.used)

/** Those the person left out of use when the files were laid out, beside the ones in use. */
export const withUnused = (
  draft: readonly DraftPart[],
  laid: readonly LaidPart[]
): readonly DraftPart[] =>
  [
    ...draft,
    ...laid.flatMap((one): DraftPart[] => {
      const inUse = laid.find(({ used, level }) => used && level === one.level)
      const now = draft.find(({ id }) => id === inUse?.id)
      return one.used || !now ? [] : [{ ...one, level: now.level, by: now.by, isSure: true }]
    })
  ].toSorted(inTurn)

function withNew(kept: readonly KeptInside[], came: readonly PartFacts[]): readonly DraftPart[] {
  const stays = new Map(
    kept.filter((one) => !came.some((other) => isAgainOf(one, other))).map((one) => [one.id, one])
  )
  const older = new Map(
    came.map((one) => [one.id, kept.find((other) => isAgainOf(other, one))] as const)
  )
  const facts = [...stays.values(), ...came].map((one): PartFacts => {
    const before = stays.get(one.id)
    const { level = null, by } = before ?? older.get(one.id) ?? {}
    const isSaid = before || by === 'person' || (one.fileLevel ?? one.nameLevel) === null
    return level !== null && isSaid ? { ...one, fileLevel: level, nameLevel: null } : one
  })
  return orderNamed(withOwnNames(facts), (id) => stays.has(id))
    .map((part) => {
      const before = stays.get(part.id)
      if (before) {
        return { ...before, name: part.name, isSure: before.isSure ?? true }
      }
      const old = older.get(part.id)
      const isAsItWas = old !== undefined && part.level === old.level
      return {
        ...part,
        ...(isAsItWas && { by: old.by, isSure: true }),
        used: old?.used ?? true,
        from: null
      }
    })
    .toSorted((a, b) => a.level - b.level)
}

/** The first phases that begin together, when the person has yet to choose between them. */
export const toChoose = (draft: readonly DraftPart[]): readonly DraftPart[] =>
  sameLevelParts(draft.filter(({ used }) => used))[0] ?? []

export const withPart = (
  draft: readonly DraftPart[],
  id: string,
  change: Partial<DraftPart>
): readonly DraftPart[] => draft.map((part) => (part.id === id ? { ...part, ...change } : part))
