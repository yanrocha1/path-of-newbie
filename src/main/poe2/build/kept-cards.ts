import {
  LONGEST_BUILD_LABEL,
  MOST_KEPT_BUILDS,
  Poe2BuildError,
  saidLevel,
  type BuildOrigin,
  type Poe2Build,
  type Poe2KeptBuild
} from '../../../shared/poe2/build'
import { buildName } from '../../../shared/poe2/build/build-name'
import { reachOfSource } from '../../../shared/poe2/build/build-parts'
import {
  buildOwner,
  lastingNames,
  sameBuildOf,
  type BuildOwner
} from '../../../shared/poe2/build/build-owner'
import {
  freeId,
  labelIn,
  MOST_LINKED,
  NEW_ENTRY,
  withCharacter,
  withEntry,
  type KeptEntry,
  type KeptList
} from './kept-list'

const MOST_NAMES = 20

/** What the list says of a build, out of its file. */
export type Card = Pick<
  Poe2KeptBuild,
  'name' | 'className' | 'ascendancy' | 'level' | 'isPlanner' | 'guide' | 'parts' | 'reach'
> & {
  readonly owner: BuildOwner
  readonly importedAt: string
  readonly origin: BuildOrigin
  /** What is in it is not of the file it is known by. */
  readonly isOfOther: boolean
}
export type KnownCard = Card & { readonly id: string; readonly entry: KeptEntry }

export function cardOf(build: Poe2Build): Card {
  const { character, source } = build
  const file = 'fileName' in source ? source.fileName : ''
  return {
    owner: buildOwner(build),
    importedAt: source.importedAt,
    origin:
      source.kind === 'link'
        ? { kind: 'guide', from: source.site }
        : file
          ? { kind: 'file', from: file }
          : { kind: 'code', from: '' },
    name: buildName(build),
    className: character.className,
    ascendancy: character.ascendancy === 'None' ? null : character.ascendancy,
    level: saidLevel(build),
    isPlanner: source.kind === 'planner',
    guide: (source.kind === 'planner' && source.guide) || '',
    parts: (source.kind === 'planner' && source.parts) || [],
    reach: reachOfSource(source),
    isOfOther: source.kind === 'planner' && source.renamed !== undefined
  }
}

export function keptBuilds(
  known: readonly KnownCard[],
  current: string | null
): readonly Poe2KeptBuild[] {
  const kept = known.map(({ id, entry, importedAt, isOfOther: _isOfOther, ...card }) => ({
    ...card,
    id,
    current: id === current,
    usedAt: entry.usedAt,
    broughtAt: entry.broughtAt || importedAt,
    stage: entry.stage,
    label: entry.label,
    ...(entry.site && { origin: { kind: 'guide' as const, from: entry.site } }),
    characters: entry.characters,
    refused: entry.refused,
    marked: entry.marked,
    ...(entry.rooms && { rooms: entry.rooms }),
    ...(entry.herald && { herald: entry.herald })
  }))
  return kept.toSorted((one, other) => Number(other.current) - Number(one.current))
}

/** A moment none of the others came in: it is how the rest of the app tells one from another. */
export function momentFor(importedAt: string, known: readonly KnownCard[]): string {
  const taken = new Set(known.map((card) => card.importedAt))
  let at = importedAt
  while (taken.has(at)) {
    at = new Date(Date.parse(at) + 1).toISOString()
  }
  return at
}

/** How a build comes. */
export type Bringing = {
  /** The guide's, when its own button gave it. */
  readonly site?: string
  /** The kept build it takes the place of, or null for none; missing for the app to tell. */
  readonly into?: string | null
  /** Kept builds that are inside it now: their characters are of it. */
  readonly drop?: readonly string[]
  /** From a conversation: the name it gets, what goes with it from its older version, and what is done
   *  in its folder before it counts as brought. */
  readonly label?: string
  readonly marked?: KeptEntry['marked']
  readonly rooms?: KeptEntry['rooms']
  readonly character?: string
  readonly prepare?: (id: string, build: Poe2Build, folder: string) => Promise<void>
}

/** One of several files put together is never the newer version of a file alone, which has less; nor is
 *  what is left of them, when it is not of that file. */
function olderVersion(
  owner: BuildOwner,
  known: readonly KnownCard[],
  current: string
): string | null {
  const id = sameBuildOf(
    owner,
    known
      .filter(({ parts, isOfOther }) => parts.length < 2 && !isOfOther)
      .map((one) => ({ id: one.id, owner: one.owner, names: one.entry.names }))
  )
  const names = new Set(lastingNames(owner))
  const isNow = known.some(
    (one) => one.id === id && lastingNames(one.owner).some((name) => names.has(name))
  )
  // Off the screens nobody would see one leave for another that is only alike.
  return id === current || isNow ? id : null
}

/** A name no other in the list shows; empty when the build's own already is one. */
function labelApart(name: string, others: readonly KnownCard[]): string {
  const shown = new Set(others.map((one) => (one.entry.label || one.name).toLowerCase()))
  if (!shown.has(name.toLowerCase())) {
    return ''
  }
  for (let n = 2; ; n += 1) {
    const mark = ` (${n})`
    const label = labelIn(name.slice(0, LONGEST_BUILD_LABEL - mark.length) + mark)
    if (!shown.has(label.toLowerCase())) {
      return label
    }
  }
}

/** Where a build just brought goes: the place of its own older version, or a new one beside the others.
 *  Never the place of another. */
export function placeOf(
  brought: Poe2Build,
  there: { known: readonly KnownCard[]; list: KeptList; ids: readonly string[] },
  { site = '', into, drop = [] }: Bringing = {}
): { id: string; isNew: boolean; build: Poe2Build; entry: KeptEntry } {
  const { known, list, ids } = there
  const owner = buildOwner(brought)
  const same = into === undefined ? olderVersion(owner, known, list.current) : into
  if (into && !known.some(({ id }) => id === into)) {
    throw new Poe2BuildError('bad-file', 'the kept build is not there')
  }
  if (same === null && known.length >= MOST_KEPT_BUILDS) {
    throw new Poe2BuildError('too-many', 'no room for another build')
  }
  const id = same ?? freeId({ list, ids })
  const { importedAt } = brought.source
  const before = known.find((one) => one.id === same)
  const others = known.filter((one) => !drop.includes(one.id))
  const entry = before?.entry ?? {
    ...NEW_ENTRY,
    label: labelApart(buildName(brought), others)
  }
  const inside = known.filter((one) => drop.includes(one.id))
  const isKept = into !== undefined && before?.isPlanner
  const { source } = brought
  // The one phase left in it may be of another file than the one it is known by.
  const own = source.kind === 'planner' && source.parts?.length === 1 ? source.fileName : ''
  const renamed = isKept && own !== '' && own !== before.origin.from ? own : ''
  return {
    id,
    isNew: same === null,
    // What is tied to the build here, as its Atlas, goes on with the new version.
    build: {
      ...brought,
      source: {
        ...brought.source,
        importedAt: before?.importedAt ?? momentFor(importedAt, known),
        // By the name of its file its conversation and its Atlas are found.
        ...(isKept && { fileName: before.origin.from }),
        ...(renamed && { renamed })
      }
    },
    entry: {
      ...entry,
      broughtAt: importedAt,
      site: site || (into ? entry.site : ''),
      // The numbers of its stages are others now.
      ...(into !== undefined && {
        stage: null,
        characters: [
          ...new Set([...inside.flatMap((one) => one.entry.characters), ...entry.characters])
        ].slice(-MOST_LINKED),
        marked: entry.marked ?? inside.find((one) => one.entry.marked)?.entry.marked ?? null,
        rooms: entry.rooms ?? inside.find((one) => one.entry.rooms)?.entry.rooms
      }),
      names: [...new Set([...lastingNames(owner), ...entry.names])].slice(0, MOST_NAMES)
    }
  }
}

/** Where a build made here goes: always a place of its own, and never the screens. */
export function besideOthers(
  made: Poe2Build,
  there: { known: readonly KnownCard[]; list: KeptList; ids: readonly string[] },
  label: string,
  now: string
): { id: string; build: Poe2Build; entry: KeptEntry } {
  const { known, list, ids } = there
  if (known.length >= MOST_KEPT_BUILDS) {
    throw new Poe2BuildError('too-many', 'no room for another build')
  }
  const importedAt = momentFor(made.source.importedAt, known)
  return {
    id: freeId({ list, ids }),
    build: { ...made, source: { ...made.source, importedAt } },
    entry: {
      ...NEW_ENTRY,
      label: labelIn(label),
      usedAt: Date.parse(now) || 0,
      broughtAt: importedAt
    }
  }
}

/** The list with what a build brought or used from a conversation takes along. */
export function broughtAs(
  list: KeptList,
  id: string,
  { label, marked, rooms, character }: Pick<Bringing, 'label' | 'marked' | 'rooms' | 'character'>
): KeptList {
  const named = withEntry(list, id, {
    ...(label && { label: labelIn(label) }),
    ...(marked && { marked }),
    ...(rooms && { rooms })
  })
  return character ? withCharacter(named, character, id) : named
}
