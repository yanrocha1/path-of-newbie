import { randomBytes } from 'node:crypto'
import { access, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { renameFileWithWindowsRetryAsync } from '../../../shared/file-write/windows-retry-file-operations'
import { isClassNameId } from '../../../shared/poe2/class-names'
import { keptRoomsIn, type KeptRooms } from '../../../shared/poe2/live/said-rooms'
import { isGainLine, type GainLine } from './set-gains'
import { eraseFromCopies } from '../saved-data/erase-from-copies'
import { isHeld, readText } from '../saved-data/held-files'
import { LIVE_FILE, LIVE_OFF_FILE } from '../saved-data/saved-files'
import { isKeptAtlasLines, type KeptAtlasLines } from './atlas-lines'
import { isAreaLine, type AreaLine } from './area-lines'
import { isLevelSeen, type LevelsSeen } from './level-seen'
import { isCampaignSigns, type CampaignSigns } from './campaign-signs'
import type { LogEvent } from './log-lines'
import type { LogPlace } from './log-tail'
import { isMarkList, type PointMarks } from './marked-points'
import type { LiveAnswers } from './rebuilt'
import { isSaidBuild, type SaidBuild } from './said-build'
import { isSaidCount, WAITING, type SaidCount } from './said-count'

const FILE = LIVE_FILE
const VERSION = 1
/** The person turned it off. Apart from the other file, which an older version of the app would take for
 *  a wish to follow the game, whatever it says. */
const OFF_FILE = LIVE_OFF_FILE

/** What is kept between one opening of the app and the next, only on this PC. */
export type LiveMemory = {
  readonly version: typeof VERSION
  /** Makes what stands for a name here mean nothing anywhere else. */
  readonly salt: string
  readonly log: string | null
  readonly place: LogPlace | null
  readonly events: readonly LogEvent[]
  /** The areas that say how far each one is. Missing in a file from before 0.6, and apart from the
   *  events: an older version of the app throws away a memory with one it does not know. */
  readonly areas?: readonly AreaLine[]
  /** The points the campaign gave for the sets of weapons. Missing in a file from before that: then the
   *  log is read once more for them. */
  readonly gains?: readonly GainLine[]
  /** The points of the Atlas. Missing in a file from before 0.10, apart as the areas are. */
  readonly atlas?: KeptAtlasLines
  /** What says which points of the campaign each one took. Missing in a file from before 0.10. */
  readonly signs?: CampaignSigns
  readonly answers: LiveAnswers
  /** By character: how many points the person said it has. Missing in a file from before that. */
  readonly counts?: Readonly<Record<string, SaidCount>>
  readonly marks?: PointMarks
  /** By character: how many points the person read in the game that each set of weapons still takes. */
  readonly rooms?: Readonly<Record<string, KeptRooms>>
  readonly said?: SaidBuild
  /** By character: what of its levels the person already went along with. Missing until the log was
   *  read once, as in a file from before that. */
  readonly levels?: LevelsSeen
  /** Whether the AI may know. Missing until the person was asked, as in a file from before that. */
  readonly ai?: boolean
  /** The app turned it on by itself, and the person was not told yet. */
  readonly untold?: true
}

export function newMemory(): LiveMemory {
  return {
    version: VERSION,
    salt: randomBytes(16).toString('hex'),
    log: null,
    place: null,
    events: [],
    answers: { characters: {}, owners: {} }
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

function isEvent(raw: unknown): raw is LogEvent {
  if (!isRecord(raw) || typeof raw.at !== 'string') {
    return false
  }
  return (
    raw.kind === 'entered' ||
    (raw.kind === 'point' && typeof raw.id === 'string' && typeof raw.taken === 'boolean') ||
    (raw.kind === 'level' &&
      typeof raw.who === 'string' &&
      isClassNameId(raw.className) &&
      Number.isInteger(raw.level))
  )
}

/** One that is spoiled takes nothing else with it. */
function roomsIn(raw: unknown): LiveMemory['rooms'] {
  const whole = Object.entries(isRecord(raw) ? raw : {}).flatMap(([key, one]) => {
    const rooms = keptRoomsIn(one)
    return rooms ? [[key, rooms] as const] : []
  })
  return whole.length > 0 ? Object.fromEntries(whole) : undefined
}

/** Null when nothing was kept yet, and after the person turned it off. Throws while another program holds
 *  it: taken for spoiled, what the person said would be written over. */
export async function readMemory(folder: string): Promise<LiveMemory | null> {
  try {
    const saved = JSON.parse(await readText(path.join(folder, FILE))) as LiveMemory | null
    const isWhole =
      saved?.version === VERSION &&
      typeof saved.salt === 'string' &&
      (saved.log === null || typeof saved.log === 'string') &&
      (saved.place === null || Number.isSafeInteger(saved.place?.offset)) &&
      Array.isArray(saved.events) &&
      saved.events.every(isEvent) &&
      isRecord(saved.answers?.characters) &&
      isRecord(saved.answers.owners)
    // Of another version, or spoiled: the log itself still has it all.
    if (!isWhole) {
      return newMemory()
    }
    const { ai, areas, atlas, counts, gains, levels, marks, rooms, said, signs, untold, ...rest } =
      saved
    const read = roomsIn(rooms)
    return {
      ...rest,
      ...(untold === true && { untold }),
      ...(typeof ai === 'boolean' && { ai }),
      ...(Array.isArray(gains) && gains.every(isGainLine) && { gains }),
      ...(Array.isArray(areas) && { areas: areas.filter(isAreaLine) }),
      ...(isKeptAtlasLines(atlas) && { atlas }),
      ...(isCampaignSigns(signs) && { signs }),
      ...(isSaidBuild(said) && { said }),
      ...(isRecord(counts) && Object.values(counts).every(isSaidCount) && { counts }),
      ...(isRecord(marks) && Object.values(marks).every(isMarkList) && { marks }),
      ...(read && { rooms: read }),
      ...(isRecord(levels) && Object.values(levels).every(isLevelSeen) && { levels })
    }
  } catch (error) {
    if (isHeld(error)) {
      throw error
    }
    return (error as NodeJS.ErrnoException).code === 'ENOENT' ? null : newMemory()
  }
}

export async function saveMemory(folder: string, memory: LiveMemory): Promise<void> {
  const file = path.join(folder, FILE)
  await writeFile(`${file}.tmp`, JSON.stringify(memory))
  // Windows refuses it while anything, such as an antivirus, reads the old one.
  await renameFileWithWindowsRetryAsync(`${file}.tmp`, file)
}

/** An antivirus may hold a file for a moment. */
const sure = { force: true, maxRetries: 5, retryDelay: 100 }

/** Whether the person turned it off. What cannot be known counts as off. */
export async function wasTurnedOff(folder: string): Promise<boolean> {
  try {
    await access(path.join(folder, OFF_FILE))
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== 'ENOENT'
  }
}

/** Who turns it on has just read that the AI is told too. */
export async function turnOn(folder: string): Promise<LiveMemory> {
  const fresh = { ...newMemory(), ai: true }
  await saveMemory(folder, fresh)
  await rm(path.join(folder, OFF_FILE), sure)
  await eraseFromCopies(folder, [OFF_FILE])
  return fresh
}

/** Without what the person marked, nor what they read of each set, nor the numbers typed along with it or
 *  still waiting for a character, also in the copies. */
export async function forgetMarks(folder: string, memory: LiveMemory): Promise<LiveMemory> {
  const { marks, counts, rooms, ...rest } = memory
  if (!marks && !rooms && !counts?.[WAITING]) {
    return memory
  }
  const others = Object.entries(counts ?? {}).filter(([key]) => key !== WAITING && !marks?.[key])
  const next = others.length > 0 ? { ...rest, counts: Object.fromEntries(others) } : rest
  await saveMemory(folder, next)
  await eraseFromCopies(folder, [FILE])
  return next
}

/** Off, nothing of what was read stays. */
export async function turnOff(folder: string): Promise<void> {
  await writeFile(path.join(folder, OFF_FILE), JSON.stringify({ off: true }))
  await eraseMemory(folder)
}

export async function eraseMemory(folder: string): Promise<void> {
  const file = path.join(folder, FILE)
  await rm(`${file}.tmp`, sure)
  await rm(file, sure)
  await eraseFromCopies(folder, [FILE])
}
