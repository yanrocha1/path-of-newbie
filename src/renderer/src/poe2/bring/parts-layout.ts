import {
  orderParts,
  sameLevelParts,
  withOwnNames,
  type PartFacts,
  type Poe2BroughtBuild
} from '../../../../shared/poe2/build'
import type { Talk } from './bring-state'
import type { DraftPart } from './parts-draft'
import { differ } from './parts-apart'

export type LaidPart = DraftPart & {
  /** The same phase came more than once, and the newest is the one in use. */
  readonly isAgain: boolean
  /** Of another ascendancy than most of them: perhaps of another guide. */
  readonly isOdd: boolean
}
export type Laid = {
  /** In the order they are played. */
  readonly parts: readonly LaidPart[]
  /** Of another class: they never are of the same build. */
  readonly others: readonly Poe2BroughtBuild[]
}

/** The one there are most of; null when two are as many. */
function most(all: readonly (string | null)[]): string | null {
  const count = new Map<string, number>()
  for (const one of all) {
    if (one) {
      count.set(one, (count.get(one) ?? 0) + 1)
    }
  }
  const [first, second] = [...count].toSorted(([, a], [, b]) => b - a)
  return first && first[1] !== second?.[1] ? first[0] : null
}

/** The files with the levels the person gave them, as if the files said so. */
export const withSaid = <T extends PartFacts>(
  parts: readonly T[],
  said: Talk['said']
): readonly T[] =>
  parts.map((one) => {
    const level = said[one.id]
    return level === undefined ? one : { ...one, fileLevel: level, nameLevel: null }
  })

/** What came, as the build it would make: whose class it is, the order, and which one is used of two for
 *  the same level. The person sees it whole and changes what is wrong, so nothing more is asked. */
export function layOut(
  tray: readonly Poe2BroughtBuild[],
  { said, picked }: Pick<Talk, 'said' | 'picked'>
): Laid {
  const last = picked.findLast((id) => tray.some((one) => one.id === id && one.className))
  const className =
    tray.find(({ id }) => id === last)?.className ?? most(tray.map((one) => one.className))
  const own = tray.filter((one) => !differ(one.className, className))
  const others = tray.filter((one) => differ(one.className, className))
  const ordered = orderParts(withSaid(own, said)).map((part) => {
    const level = said[part.id]
    return level === undefined ? part : { ...part, level, by: 'person' as const, isSure: true }
  })
  const isSameName = (one: PartFacts, other: PartFacts): boolean =>
    one.name === other.name && one.points === other.points
  const unused = new Map<string, { isAgain: boolean; of: string }>()
  // Of two classes as many times, only the person can say which one: until then nothing is compared.
  const isTied = className === null && own.some((one) => one.className)
  for (const all of isTied ? [] : sameLevelParts(ordered)) {
    const inUse =
      all.find(({ id }) => id === picked.findLast((one) => all.some((part) => part.id === one))) ??
      all.toSorted((a, b) => a.points - b.points || b.at - a.at)[0]!
    for (const one of all) {
      if (one !== inUse) {
        unused.set(one.id, { isAgain: isSameName(one, inUse), of: inUse.id })
      }
    }
  }
  // A phase that came twice is still one name: only the others need theirs told apart.
  const names = new Map(
    withOwnNames(ordered.filter(({ id }) => !unused.get(id)?.isAgain)).map((one) => [
      one.id,
      one.name
    ])
  )
  const nameNow = ({ id, name }: PartFacts): string =>
    names.get(id) ?? names.get(unused.get(id)?.of ?? '') ?? name
  const ascendancy = most(own.map((one) => one.ascendancy))
  return {
    parts: ordered
      .map((part) => ({
        ...part,
        name: nameNow(part),
        used: !unused.has(part.id),
        from: null,
        isAgain: unused.get(part.id)?.isAgain ?? false,
        isOdd: differ(part.ascendancy, ascendancy)
      }))
      .toSorted((a, b) => a.level - b.level || Number(b.used) - Number(a.used)),
    others
  }
}

const plain = (name: string): string => name.toLowerCase().replace(/[^\p{L}\d]+/gu, '')

/** The phases the guide lists that did not come yet. The site writes its own name, or the guide's, around
 *  the phase's in the file; each file answers for one phase only. */
export function notHereYet(
  listed: readonly string[],
  tray: readonly Pick<PartFacts, 'name' | 'file'>[]
): readonly string[] {
  const left = tray.map(({ name, file }) => [plain(name), plain(file)])
  const here = new Set<string>()
  const match = (isIt: (said: string, name: string) => boolean): void => {
    for (const one of listed.toSorted((a, b) => b.length - a.length)) {
      const name = plain(one)
      const at =
        here.has(one) || !name ? -1 : left.findIndex((all) => all.some((s) => isIt(s, name)))
      if (at >= 0) {
        left.splice(at, 1)
        here.add(one)
      }
    }
  }
  match((said, name) => said === name)
  match((said, name) => said.includes(name))
  return listed.filter((one) => !here.has(one))
}
