import { randomUUID } from 'node:crypto'
import { readdir, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import { LONGEST_BUILD_LABEL, type BuildSelection } from '../../../shared/poe2/build'
import { cutAtWord } from '../../../shared/poe2/cut-at-word'
import { heraldPaceIn, type HeraldPace } from '../../../shared/poe2/engine'
import { keptRoomsIn, type KeptRooms } from '../../../shared/poe2/live/said-rooms'
import { POE2_LEVELING_AI_FILE, POE2_LEVELING_FILE } from '../leveling/leveling-files'
import { POE2_PLANS_FILE } from '../plan/plan-shelf'
import { isHeld, isThere, readText, readTextPatiently, writeWhole } from '../saved-data/held-files'
import { POE2_SHOPPING_FILE } from '../shopping/shopping-shelf'
import { POE2_SWAPS_FILE } from '../swap/swap-history'
import { isPathFolder, PATHS_FOLDER } from '../paths/path-files'
import { forgetFollowed } from './follow-file'

export const POE2_BUILD_STORAGE_FILE = 'poe2-build.json'
/** Where the build's text was kept apart, before both went into one file. */
export const POE2_BUILD_OLD_XML_FILE = 'poe2-build.xml'
/** Which build is on the screens, and what only the list knows of each. The builds are found without it. */
export const KEPT_LIST_FILE = 'poe2-builds.json'
/** A folder for each build, with the same files the first one has in the app's own folder. */
export const KEPT_FOLDER = 'poe2-builds'

/** Kept where the versions with only one build had it, so whoever comes from one of them has it here. */
export const FIRST = 'first'
const ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

export type KeptEntry = {
  readonly usedAt: number
  /** Empty when it is not known: the build says when it first came. */
  readonly broughtAt: string
  readonly names: readonly string[]
  readonly stage: BuildSelection | null
  /** The person's own name for it. */
  readonly label: string
  /** The guide's site, when its export button gave the file. */
  readonly site: string
  readonly characters: readonly string[]
  readonly refused: readonly string[]
  readonly marked: readonly number[] | null
  /** What the person read of each set of weapons. Missing in a list from before 0.9.1. */
  readonly rooms?: KeptRooms
  /** How they play, for the estimate of a Herald. */
  readonly herald?: HeraldPace
  /** The folder of the path in use; empty for the build's own files. */
  readonly path: string
}
export type KeptList = {
  readonly current: string
  readonly builds: Readonly<Record<string, KeptEntry>>
}

export const folderOfBuild = (root: string, id: string): string =>
  id === FIRST ? root : path.join(root, KEPT_FOLDER, id)

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? Object(value) : {}

/** Null for what is no stage, whoever wrote it. */
export function stageIn(value: unknown): BuildSelection | null {
  const { itemSetId, weaponSet, skillSetId, treeIndex } = record(value)
  return typeof itemSetId === 'string' &&
    typeof skillSetId === 'string' &&
    itemSetId.length <= 40 &&
    skillSetId.length <= 40 &&
    (weaponSet === 1 || weaponSet === 2) &&
    Number.isInteger(treeIndex)
    ? { itemSetId, weaponSet, skillSetId, treeIndex: Number(treeIndex) }
    : null
}

/** More characters than anybody plays with one build, and more points than any has. */
export const MOST_LINKED = 50
const MOST_MARKED = 400
/** As the live state names a character. */
const CHARACTER = /^[\d/: ]{19}\/\d{1,12}$/
export const isCharacterId = (value: unknown): value is string =>
  typeof value === 'string' && CHARACTER.test(value)

const charactersIn = (value: unknown): readonly string[] =>
  Array.isArray(value) ? value.filter(isCharacterId).slice(-MOST_LINKED) : []

/** Undefined for what is no list of points, whoever wrote it. */
export function markedIn(value: unknown): readonly number[] | null | undefined {
  return value === null ||
    (Array.isArray(value) &&
      value.length <= MOST_MARKED &&
      value.every((id) => Number.isInteger(id) && id >= 0))
    ? value
    : undefined
}

/** One line of plain text. */
export const labelIn = (value: unknown): string =>
  typeof value === 'string'
    ? cutAtWord(value.replace(/[\p{C}\s]+/gu, ' ').trim(), LONGEST_BUILD_LABEL)
    : ''

function entryIn(value: unknown): KeptEntry {
  const {
    usedAt,
    broughtAt,
    names,
    stage,
    label,
    site,
    characters,
    refused,
    marked,
    rooms,
    herald,
    path: inUse
  } = record(value)
  const read = keptRoomsIn(rooms)
  const pace = heraldPaceIn(herald)
  return {
    usedAt: typeof usedAt === 'number' && Number.isFinite(usedAt) ? usedAt : 0,
    broughtAt: typeof broughtAt === 'string' ? broughtAt : '',
    names: Array.isArray(names) ? names.filter((name) => typeof name === 'string') : [],
    stage: stageIn(stage),
    label: labelIn(label),
    site: labelIn(site),
    characters: charactersIn(characters),
    refused: charactersIn(refused),
    marked: markedIn(marked) ?? null,
    ...(read && { rooms: read }),
    ...(pace && { herald: pace }),
    path: typeof inUse === 'string' && isPathFolder(inUse) ? inUse : ''
  }
}

export const NEW_ENTRY: KeptEntry = {
  usedAt: 0,
  broughtAt: '',
  names: [],
  stage: null,
  label: '',
  site: '',
  characters: [],
  refused: [],
  marked: null,
  path: ''
}

/** The list with this about one build changed. */
export const withEntry = (
  { current, builds }: KeptList,
  id: string,
  entry: Partial<KeptEntry>
): KeptList => ({
  current,
  builds: { ...builds, [id]: { ...(builds[id] ?? NEW_ENTRY), ...entry } }
})

/** The list with this character in one build and in no other. With null, in none of those there are. */
export function withCharacter(
  { current, builds }: KeptList,
  character: string,
  id: string | null
): KeptList {
  const without = (all: readonly string[]): readonly string[] =>
    all.filter((one) => one !== character)
  const added = (all: readonly string[]): readonly string[] =>
    [...without(all), character].slice(-MOST_LINKED)
  return {
    current,
    builds: Object.fromEntries(
      Object.entries(builds).map(([one, entry]) => [
        one,
        {
          ...entry,
          characters: one === id ? added(entry.characters) : without(entry.characters),
          refused: id === null ? added(entry.refused) : without(entry.refused)
        }
      ])
    )
  }
}

/** The list with this one on the screens from now on. `left`: the one before it, if it still is. */
export function usingBuild(
  list: KeptList,
  { id, left, now }: { id: string; left: string | null; now: string },
  entry: Partial<KeptEntry> = {}
): KeptList {
  const latest = Math.max(0, ...Object.values(list.builds).map(({ usedAt }) => usedAt))
  // Two in the same moment, or a clock that went back, still have an order.
  const at = Math.max(Date.parse(now) || 0, latest + 1)
  const before = left === null ? list : withEntry(list, left, { usedAt: at })
  return { ...withEntry(before, id, { ...entry, usedAt: at + 1 }), current: id }
}

/** Null while another program holds it, which is not the same as there being none. */
export async function readList(root: string, read = readText): Promise<KeptList | null> {
  try {
    const { current, builds } = record(JSON.parse(await read(path.join(root, KEPT_LIST_FILE))))
    return {
      current: typeof current === 'string' ? current : '',
      builds: Object.fromEntries(
        Object.entries(record(builds))
          .filter(([id]) => id === FIRST || ID.test(id))
          .map(([id, entry]) => [id, entryIn(entry)])
      )
    }
  } catch (error) {
    return isHeld(error) ? null : { current: '', builds: {} }
  }
}

export const saveList = (root: string, { current, builds }: KeptList): Promise<void> =>
  writeWhole(path.join(root, KEPT_LIST_FILE), JSON.stringify({ version: 1, current, builds }))

const changedAt = (root: string, id: string): Promise<number | null> =>
  stat(path.join(folderOfBuild(root, id), POE2_BUILD_STORAGE_FILE)).then(
    (file) => (file.isFile() ? file.mtimeMs : null),
    () => null
  )

export type OnDisk = {
  readonly list: KeptList
  readonly ids: readonly string[]
  /** The list was held all along: this one was made up from the builds there are. */
  readonly isListHeld: boolean
}

/** What is there counts, and not what the list says: one without the other never hides a build. */
export async function buildsOnDisk(root: string): Promise<OnDisk> {
  const kept = await readList(root, readTextPatiently)
  const list = kept ?? { current: '', builds: {} }
  const names = await readdir(path.join(root, KEPT_FOLDER)).catch(() => [])
  const ids: string[] = []
  const builds = { ...list.builds }
  for (const id of [FIRST, ...names.filter((name) => ID.test(name))]) {
    const at = await changedAt(root, id)
    if (at !== null) {
      ids.push(id)
      builds[id] ??= { ...NEW_ENTRY, usedAt: at }
    }
  }
  const newest = ids.toSorted((one, other) => builds[other]!.usedAt - builds[one]!.usedAt)[0]
  return {
    list: { current: ids.includes(list.current) ? list.current : (newest ?? FIRST), builds },
    ids,
    isListHeld: kept === null
  }
}

/** The first place is taken again only when nothing was ever left in it, not even something damaged. */
export const freeId = ({ list, ids }: Pick<OnDisk, 'list' | 'ids'>): string =>
  ids.includes(FIRST) || list.builds[FIRST] ? randomUUID() : FIRST

/** The build itself goes first: with only that done, none of the rest is of any build. */
export async function removeBuildFiles(root: string, id: string): Promise<void> {
  const folder = folderOfBuild(root, id)
  const drop = (name: string): Promise<void> => rm(path.join(folder, name), { force: true })
  await drop(POE2_BUILD_STORAGE_FILE)
  if (id !== FIRST) {
    await rm(folder, { recursive: true, force: true, maxRetries: 5 })
    return
  }
  const files = [
    POE2_BUILD_OLD_XML_FILE,
    POE2_SWAPS_FILE,
    POE2_PLANS_FILE,
    POE2_SHOPPING_FILE,
    POE2_LEVELING_FILE,
    POE2_LEVELING_AI_FILE
  ]
  for (const name of files.flatMap((file) => [file, `${file}.tmp`])) {
    await drop(name)
  }
  await drop(`${POE2_BUILD_STORAGE_FILE}.tmp`)
  await rm(path.join(folder, PATHS_FOLDER), { recursive: true, force: true, maxRetries: 5 })
  await forgetFollowed(root)
}

/** Its file may have been being read as the build was removed, and written down again after it. */
export async function forgetIfGone(folder: string): Promise<void> {
  if (!(await isThere(path.join(folder, POE2_BUILD_STORAGE_FILE)))) {
    await forgetFollowed(folder)
  }
}
