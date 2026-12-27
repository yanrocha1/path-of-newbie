import {
  orderParts,
  sameLevelParts,
  titleOfGuide,
  withOwnNames,
  type OrderedPart,
  type PartFacts,
  type Poe2KeptPart
} from '../../../../shared/poe2/build'
import { differ } from './parts-apart'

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
  ((old.name === came.name || old.name === old.file) &&
    fileOf(old) === fileOf(came) &&
    !differ(old.guide, came.guide) &&
    !differ(old.className, came.className) &&
    ((old.guide !== '' && old.guide === came.guide) || old.points === came.points))

/** Phases of more than one guide: no name nor number of theirs was made to fit the other's. */
export const isOfManyGuides = (parts: readonly PartFacts[]): boolean =>
  new Set(parts.flatMap(({ guide }) => guide || [])).size > 1

/** The guide of a phase, for a list of several guides where its own name does not say it. */
export function guideBeside({ name, guide }: PartFacts, parts: readonly PartFacts[]): string {
  const title = isOfManyGuides(parts) ? titleOfGuide(guide) : ''
  return name.toLowerCase().includes(title.toLowerCase()) ? '' : title
}

/** The phases there were, at the levels they had, and the new ones among them. One that came again
 *  takes the place of its older self, at the level the person gave it. */
export function draftWith(
  kept: readonly (Poe2KeptPart & Pick<DraftPart, 'from'> & Partial<Pick<DraftPart, 'isSure'>>)[],
  came: readonly PartFacts[]
): readonly DraftPart[] {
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
  return orderParts(withOwnNames(facts))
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
