import { Poe2BuildError } from '../../../shared/poe2/build'
import { MAX_PLANNER_FILE_BYTES } from './build-limits'

const MAX_PASSIVES = 1_500
const MAX_SKILLS = 300
const MAX_SUPPORTS = 40
const MAX_ITEMS = 400
const MAX_ID = 200
const MAX_LINK = 300
const MAX_NOTE = 4_000
const FIRST_LEVEL = 1
const LAST_LEVEL = 100

export type PlannerEntry = {
  readonly id: string
  readonly from: number
  readonly to: number
  /** As written: with the game's marks, and by somebody we do not know. */
  readonly note: string
}
export type PlannerPassive = PlannerEntry & { readonly weaponSet: 0 | 1 | 2 }
export type PlannerSkill = PlannerEntry & { readonly supports: readonly PlannerEntry[] }
export type PlannerItem = PlannerEntry & {
  readonly place: number | null
  readonly unique: string | null
}

/** The game's build file, with only the fields the app uses. */
export type PlannerFile = {
  readonly name: string
  /** The page of its guide, as written. */
  readonly link?: string
  readonly ascendancy: string | null
  readonly passives: readonly PlannerPassive[]
  readonly skills: readonly PlannerSkill[]
  readonly items: readonly PlannerItem[]
}

type Fields = Readonly<Record<string, unknown>>

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const textIn = (value: unknown, limit: number): string =>
  typeof value === 'string' ? value.slice(0, limit) : ''

/** Only a number, or one written as text: `Number` also makes one of null, true and lists. */
const numberIn = (value: unknown): number =>
  typeof value === 'number' || (typeof value === 'string' && value.trim())
    ? Number(value)
    : Number.NaN

/** A side left open goes to the first or the last level. Every level when the file gives none, or
 *  gives something that is no pair of levels. */
function levels(raw: unknown): { from: number; to: number } {
  const [first, last]: unknown[] = Array.isArray(raw) ? raw : []
  const from = numberIn(first ?? FIRST_LEVEL)
  const to = numberIn(last ?? LAST_LEVEL)
  if (!(from <= to) || to < FIRST_LEVEL || from > LAST_LEVEL) {
    return { from: FIRST_LEVEL, to: LAST_LEVEL }
  }
  return {
    from: Math.max(FIRST_LEVEL, Math.floor(from)),
    to: Math.min(LAST_LEVEL, Math.floor(to))
  }
}

/** The format allows a bare id wherever an entry goes. */
function entries<T>(
  raw: unknown,
  limit: number,
  idField: string,
  more: (entry: PlannerEntry, from: Fields) => T
): T[] {
  if (raw === undefined || raw === null) {
    return []
  }
  if (!Array.isArray(raw)) {
    throw new Poe2BuildError('bad-file', `${idField} list is not a list`)
  }
  if (raw.length > limit) {
    throw new Poe2BuildError('too-large', 'more entries than any build has')
  }
  return raw.flatMap((value: unknown) => {
    const from: Fields =
      typeof value === 'string' ? { [idField]: value } : isFields(value) ? value : {}
    const id = textIn(from[idField], MAX_ID)
    return id
      ? [
          more(
            { id, ...levels(from.level_interval), note: textIn(from.additional_text, MAX_NOTE) },
            from
          )
        ]
      : []
  })
}

/** Reads the text of a .build file. What is no build of the game's planner is refused. */
export function readPlannerFile(text: string): PlannerFile {
  if (Buffer.byteLength(text, 'utf8') > MAX_PLANNER_FILE_BYTES) {
    throw new Poe2BuildError('too-large', 'planner file exceeds size limit')
  }
  let raw: unknown
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch (error) {
    throw new Poe2BuildError('bad-file', 'planner file is not JSON', { cause: error })
  }
  if (!isFields(raw)) {
    throw new Poe2BuildError('bad-file', 'planner file is not an object')
  }
  const file: PlannerFile = {
    name: textIn(raw.name, MAX_ID),
    link: textIn(raw.link, MAX_LINK),
    ascendancy: textIn(raw.ascendancy, 40) || textIn(raw.ascendency, 40) || null,
    passives: entries(raw.passives, MAX_PASSIVES, 'id', (entry, { weapon_set: set }) => ({
      ...entry,
      weaponSet: numberIn(set) === 1 ? 1 : numberIn(set) === 2 ? 2 : 0
    })),
    skills: entries(raw.skills, MAX_SKILLS, 'id', (entry, { support_skills: supports }) => ({
      ...entry,
      supports: entries(supports, MAX_SUPPORTS, 'id', (support) => support)
    })),
    items: entries(raw.inventory_slots, MAX_ITEMS, 'inventory_id', (entry, from) => ({
      ...entry,
      place: Number.isInteger(from.slot_x) ? Number(from.slot_x) : null,
      unique: textIn(from.unique_name, 80).trim() || null
    }))
  }
  if (file.passives.length + file.skills.length + file.items.length === 0) {
    throw new Poe2BuildError('bad-file', 'planner file has no points, gems or items')
  }
  return file
}
