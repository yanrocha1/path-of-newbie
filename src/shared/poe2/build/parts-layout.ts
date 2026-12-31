import {
  compareText,
  CHEAP,
  MOST_PARTS,
  sameLevelParts,
  withOwnNames,
  type OrderedPart,
  type PartFacts
} from './build-parts'
import { byName, guideKey, ONE_GUIDE } from './guide-names'
import { areAlike, orderNamed, withSharedNames, type NamedPhase, type Phase } from './same-name'

/** What the person said of the files: the level of a phase, and which of two they want. */
export type SaidOfParts = {
  readonly said: Readonly<Record<string, number>>
  readonly picked: readonly string[]
}
/** A file as it waits, with the moment it came for who has no date. */
export type WaitingPart = PartFacts & { readonly at?: number }

/** What an unused file is beside the one in use: the same, another version of it, another way of the
 *  same moment, or one of the same name with other points, that the person left. */
export type Beside = 'again' | 'version' | 'option' | 'same-name'
/** Why this one is in use, and not those beside it. */
export type WhyUsed = 'person' | 'newest' | 'same-date' | 'points' | 'cheap' | 'name'

export type LaidPart<T extends WaitingPart = WaitingPart> = OrderedPart<T> & {
  readonly used: boolean
  readonly from: null
  /** Null for the one in use. */
  readonly beside: Beside | null
  /** Empty when nothing is beside it. */
  readonly why: readonly WhyUsed[]
  /** Of another ascendancy than most of them: perhaps of another guide. */
  readonly isOdd: boolean
  /** The name other files have too, with other points: only the person knows if they are phases. */
  readonly shared: string | null
}
export type Laid<T extends WaitingPart = WaitingPart> = {
  /** In the order they are played. */
  readonly parts: readonly LaidPart<T>[]
  /** Of another class: they never are of the same build. */
  readonly others: readonly T[]
  /** Of another guide than the one the person chose. */
  readonly apart: readonly T[]
  /** The files of each guide, when they are of more than one and only the person can say which. */
  readonly guides: readonly (readonly T[])[]
  /** The guides the person did not choose, each with its files. */
  readonly left: readonly (readonly T[])[]
  /** Only their names say they are of different guides: they may be of one. */
  readonly isByName: boolean
}

/** The person's word for a whole guide, or a class, among those they picked: it says nothing of one file. */
export const pickOfGuide = (guide: string): string => `guide ${guide}`
export const pickOfClass = (className: string): string => `class ${className}`

/** Both are known, and not the same. */
export const differ = (one: string | null, other: string | null): boolean =>
  Boolean(one && other && one !== other)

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
  said: SaidOfParts['said']
): readonly T[] =>
  parts.map((one) => {
    const level = said[one.id]
    return level === undefined ? one : { ...one, fileLevel: level, nameLevel: null }
  })

/** Each guide by itself, the one with more files first. Those that name no guide go with the only one
 *  there is, or by themselves. */
export function byGuide<T extends PartFacts>(parts: readonly T[]): readonly (readonly T[])[] {
  const groups = new Map<string, T[]>()
  for (const part of parts) {
    groups.set(part.guide, [...(groups.get(part.guide) ?? []), part])
  }
  if (groups.size < 2 || (groups.size === 2 && groups.has(''))) {
    return parts.length > 0 ? [parts] : []
  }
  return [...groups]
    .toSorted(([one, a], [other, b]) => b.length - a.length || compareText(one, other))
    .map(([, all]) => all)
}

/** Files that bring the same, whatever their names. An older version of the app did not say. */
export const isSameContent = (one: PartFacts, other: PartFacts): boolean =>
  one.mark === undefined || other.mark === undefined
    ? one.name === other.name && one.points === other.points
    : one.mark === other.mark

/** One phase as its author left it on two days. Files with the guide's own name inside are told apart
 *  by the names of the files, and with that name too, by points far from the other's. */
const isVersionOf = (one: PartFacts, other: PartFacts): boolean =>
  one.name === other.name &&
  one.file === other.file &&
  !differ(one.guide, other.guide) &&
  areAlike(one, other)

const dateOf = ({ made, at }: WaitingPart): number => made ?? at ?? 0
const byNewest = (a: WaitingPart, b: WaitingPart): number =>
  dateOf(b) - dateOf(a) || compareText(a.mark ?? '', b.mark ?? '')

/** Files that are one phase, with the one in use of each: the last the person picked, else the newest. */
function phasesOnce<T extends WaitingPart>(
  parts: readonly T[],
  picked: readonly string[]
): readonly Phase<T>[] {
  const phases: T[][] = []
  for (const part of parts.toSorted(byNewest)) {
    // Against the newest alone: from one to another, small changes would add up.
    const phase = phases.find(
      (all) => all.some((one) => isSameContent(one, part)) || isVersionOf(all[0]!, part)
    )
    if (phase) {
      phase.push(part)
    } else {
      phases.push([part])
    }
  }
  return phases.map((all) => {
    const last = picked.findLast((id) => all.some((one) => one.id === id))
    const use = all.find(({ id }) => id === last) ?? all[0]!
    return { use, rest: all.filter((one) => one !== use) }
  })
}

const isCheap = ({ name, file }: PartFacts): boolean => CHEAP.test(name) || CHEAP.test(file)
/** The one that asks for less comes first, and never the one that arrived first. */
const bySuggested = (a: PartFacts, b: PartFacts): number =>
  a.points - b.points ||
  Number(isCheap(b)) - Number(isCheap(a)) ||
  compareText(a.name, b.name) ||
  compareText(a.file, b.file) ||
  compareText(a.mark ?? '', b.mark ?? '')

const whySuggested = (use: PartFacts, next: PartFacts): WhyUsed =>
  use.points !== next.points ? 'points' : isCheap(use) !== isCheap(next) ? 'cheap' : 'name'

/** What came, as the build it would make: whose class and which guide it is, the order, and which one is
 *  used of two for the same moment. The person sees it whole and changes what is wrong. The same files
 *  make the same build, whatever order they came in. */
export function layOut<T extends WaitingPart>(
  tray: readonly T[],
  { said, picked }: SaidOfParts
): Laid<T> {
  /** What the last word that is of one of them is of. */
  const lastPicked = (parts: readonly T[], keyOf: (one: T) => string): T | undefined =>
    picked
      .toReversed()
      .flatMap((one) => parts.find((part) => part.id === one || keyOf(part) === one) ?? [])
      .at(0)
  const className =
    lastPicked(
      tray.filter((one) => one.className),
      (one) => pickOfClass(one.className ?? '')
    )?.className ?? most(tray.map((one) => one.className))
  const ofClass = tray.filter((one) => !differ(one.className, className))
  const others = tray.filter((one) => differ(one.className, className))
  // Of two classes as many times, only the person can say which one: until then nothing is compared.
  const isTied = className === null && ofClass.some((one) => one.className)
  const byPage = isTied ? [ofClass] : byGuide(ofClass)
  const lastOfGuide = lastPicked(ofClass, (one) => pickOfGuide(guideKey(one)))
  const isGuideWord = (one: string): boolean =>
    one === ONE_GUIDE || ofClass.some((part) => pickOfGuide(guideKey(part)) === one)
  const mayBeMany = !isTied && byPage.length === 1 && picked.findLast(isGuideWord) !== ONE_GUIDE
  const guides = mayBeMany ? byName(ofClass) : byPage
  const isByName = mayBeMany && guides.length > 1
  const own =
    guides.length < 2 ? ofClass : guides.find((all) => all.some((one) => one === lastOfGuide))
  if (!own) {
    return { parts: [], others, apart: [], guides, left: [], isByName }
  }
  const phases: readonly NamedPhase<T>[] = isTied
    ? own.map((use) => ({ use, rest: [], left: [], shared: null }))
    : withSharedNames(phasesOnce(own, picked), picked)
  const isSaid = (id: string): boolean => said[id] !== undefined
  const ordered = orderNamed(
    withSaid(
      phases.map(({ use }) => use),
      said
    ),
    isSaid
  ).map((part) => (isSaid(part.id) ? { ...part, by: 'person' as const, isSure: true } : part))
  const usedBy = new Map<string, string>()
  const why = new Map<string, WhyUsed[]>()
  const because = (id: string, one: WhyUsed): void => {
    why.set(id, [...(why.get(id) ?? []).filter((other) => other !== one), one])
  }
  for (const all of isTied ? [] : sameLevelParts(ordered)) {
    const chosen = picked.findLast((id) => all.some((part) => part.id === id))
    const inOrder = all.toSorted(bySuggested)
    const inUse = all.find(({ id }) => id === chosen) ?? inOrder[0]!
    because(inUse.id, chosen ? 'person' : whySuggested(inUse, inOrder[1]!))
    for (const one of all) {
      if (one !== inUse) {
        usedBy.set(one.id, inUse.id)
      }
    }
  }
  const names = new Map(withOwnNames(ordered).map((one) => [one.id, one.name]))
  const ascendancy = most(own.map((one) => one.ascendancy))
  const laid = ordered.flatMap((part): LaidPart<T>[] => {
    const { rest, left, shared } = phases.find(({ use }) => use.id === part.id)!
    const older = rest.filter((one) => !isSameContent(one, part))
    const isUsed = !usedBy.has(part.id)
    if (older.length > 0 && isUsed) {
      const [next] = older.toSorted(byNewest)
      because(
        part.id,
        picked.includes(part.id)
          ? 'person'
          : dateOf(next!) === dateOf(part)
            ? 'same-date'
            : 'newest'
      )
    }
    if (left.length > 0 && isUsed) {
      because(part.id, 'person')
    }
    const as = (one: OrderedPart<T>, beside: Beside | null): LaidPart<T> => ({
      ...one,
      name: names.get(part.id) ?? one.name,
      used: beside === null,
      from: null,
      beside,
      why: beside === null ? (why.get(one.id) ?? []) : [],
      isOdd: differ(one.ascendancy, ascendancy),
      shared
    })
    return [
      as(part, isUsed ? null : 'option'),
      ...rest.map((one) =>
        as(
          { ...one, level: part.level, by: part.by, isSure: part.isSure },
          isSameContent(one, part) ? 'again' : 'version'
        )
      ),
      ...left.map((one) =>
        as({ ...one, level: part.level, by: part.by, isSure: part.isSure }, 'same-name')
      )
    ]
  })
  return {
    parts: laid.toSorted((a, b) => a.level - b.level || Number(b.used) - Number(a.used)),
    others,
    apart: ofClass.filter((one) => !own.includes(one)),
    guides: [],
    left: guides.filter((all) => all !== own && guides.length > 1),
    isByName
  }
}

/** What goes into the build of what is laid out: a file that came twice is there once, and older
 *  versions stay for the person to change their mind while there is room. */
export function toJoin<T extends WaitingPart>(
  parts: readonly LaidPart<T>[]
): readonly LaidPart<T>[] {
  const once = parts.filter(({ beside }) => beside !== 'again')
  return once.length > MOST_PARTS
    ? once.filter(({ beside }) => beside !== 'version' && beside !== 'same-name')
    : once
}

const plain = (name: string): string => name.toLowerCase().replace(/[^\p{L}\d]+/gu, '')
/** Shorter than this, a name is inside many others. */
const SHORTEST_NAME = 3

/** The phases the guide lists that did not come yet, and the files whose names are of none of them: while
 *  there is one of these, it may be any that seems to be missing. The site writes its own name, or the
 *  guide's, around the phase's in the file; each file answers for one phase only. */
export function notHereYet<T extends Pick<PartFacts, 'name' | 'file'>>(
  listed: readonly string[],
  tray: readonly T[]
): { readonly missing: readonly string[]; readonly unknown: readonly T[] } {
  type Match = (said: string, name: string) => boolean
  const ways: readonly Match[] = [
    (said, name) => said === name,
    (said, name) => said.includes(name),
    // The button may say the level too.
    (said, name) => said.length >= SHORTEST_NAME && name.includes(said)
  ]
  const isOf = ({ name, file }: T, one: string, isIt: Match): boolean =>
    plain(one) !== '' && [plain(name), plain(file)].some((said) => isIt(said, plain(one)))
  const left = [...tray]
  const here = new Set<string>()
  for (const isIt of ways) {
    for (const one of listed.toSorted((a, b) => b.length - a.length)) {
      const at = here.has(one) ? -1 : left.findIndex((part) => isOf(part, one, isIt))
      if (at >= 0) {
        left.splice(at, 1)
        here.add(one)
      }
    }
  }
  return {
    missing: listed.filter((one) => !here.has(one)),
    unknown: left.filter(
      (part) => !listed.some((one) => ways.some((isIt) => isOf(part, one, isIt)))
    )
  }
}
