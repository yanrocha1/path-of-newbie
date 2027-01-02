import { open, readFile, stat } from 'node:fs/promises'
import { isAtlasPointsWhole } from '../../../shared/poe2/atlas/atlas-points-text'
import { isPoe2Build } from '../../../shared/poe2/build'
import { ATLAS_POINTS_FILE } from '../atlas/atlas-points-file'
import { KEPT_LIST_FILE, POE2_BUILD_STORAGE_FILE } from '../build/kept-list'
import {
  POE2_CAMPAIGN_FILE,
  POE2_LEVELING_AI_FILE,
  POE2_LEVELING_FILE
} from '../leveling/leveling-files'
import { POE2_IMPROVE_FILE } from '../improve/improve-shelf'
import { POE2_PLANS_FILE } from '../plan/plan-shelf'
import { POE2_SHOPPING_FILE } from '../shopping/shopping-shelf'
import { POE2_SWAPS_FILE } from '../swap/swap-history'
import { USED_BUILDS_FILE } from '../use-build/used-file'
import { isMissing } from './held-files'
import { LIVE_FILE, PIECES_FILE, SHOTS_FILE } from './saved-files'

type Check = (value: unknown) => boolean

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const ofVersion =
  (...known: readonly number[]): Check =>
  (value) =>
    isRecord(value) && known.includes(Number(value.version))

/** Whether this version of the app can read each one. Any other is an object with loose choices, where
 *  a missing one has its own default. A new form of a file gets its number here. */
const CHECKS: Readonly<Record<string, Check>> = {
  [POE2_BUILD_STORAGE_FILE]: isPoe2Build,
  [POE2_SWAPS_FILE]: Array.isArray,
  [POE2_PLANS_FILE]: Array.isArray,
  // The shelf drops version 1 by itself: it is old, not broken.
  [POE2_IMPROVE_FILE]: ofVersion(1, 2),
  [POE2_SHOPPING_FILE]: ofVersion(1),
  [POE2_LEVELING_FILE]: ofVersion(1),
  [POE2_LEVELING_AI_FILE]: ofVersion(1),
  [POE2_CAMPAIGN_FILE]: ofVersion(1),
  [KEPT_LIST_FILE]: ofVersion(1),
  [USED_BUILDS_FILE]: ofVersion(1),
  [LIVE_FILE]: ofVersion(1),
  // Version 2 has the pieces of each character apart.
  [PIECES_FILE]: ofVersion(1, 2),
  [SHOTS_FILE]: ofVersion(1)
}

function isTextWhole(name: string, text: string): boolean {
  if (name === ATLAS_POINTS_FILE) {
    return isAtlasPointsWhole(text)
  }
  try {
    return (CHECKS[name] ?? isRecord)(JSON.parse(text))
  } catch {
    return false
  }
}

const SQLITE = 'SQLite format 3\0'
const HEADER_BYTES = 100
const LARGEST_PAGE = 65_536

const WAL_MARK = 0x377f0682
const WAL_HEADER = 32
const FRAME_HEADER = 24

/** The pages still beside the file. An app that stops while they go into it leaves the first of them
 *  there and the file short of the last; SQLite then takes them from here. */
async function pagesBeside(file: string, page: number): Promise<ReadonlySet<number>> {
  const found = new Set<number>()
  let handle
  try {
    handle = await open(`${file}-wal`, 'r')
  } catch (error) {
    if (isMissing(error)) {
      return found
    }
    throw error
  }
  try {
    const { size } = await handle.stat()
    const header = Buffer.alloc(WAL_HEADER)
    await handle.read(header, 0, WAL_HEADER, 0)
    // Its last bit only tells how the sums were made.
    if ((header.readUInt32BE(0) & ~1) >>> 0 !== WAL_MARK || header.readUInt32BE(8) !== page) {
      return found
    }
    const frame = Buffer.alloc(FRAME_HEADER)
    for (let at = WAL_HEADER; at + FRAME_HEADER + page <= size; at += FRAME_HEADER + page) {
      await handle.read(frame, 0, FRAME_HEADER, at)
      // Of an earlier round of the same file from here on.
      if (frame.compare(header, 16, 24, 8, 16) !== 0) {
        break
      }
      found.add(frame.readUInt32BE(0))
    }
    return found
  } finally {
    await handle.close()
  }
}

/** The mark at the start, and no piece cut from the end. Damage in the middle is for its own reader. */
async function isDatabaseWhole(file: string): Promise<boolean> {
  const handle = await open(file, 'r')
  try {
    const { size } = await handle.stat()
    const header = Buffer.alloc(HEADER_BYTES)
    const { bytesRead } = await handle.read(header, 0, HEADER_BYTES, 0)
    if (bytesRead < HEADER_BYTES || header.toString('latin1', 0, SQLITE.length) !== SQLITE) {
      return false
    }
    const said = header.readUInt16BE(16)
    const page = said === 1 ? LARGEST_PAGE : said
    // Only trusted when the last writer kept it, as SQLite itself does.
    const isCounted = header.readUInt32BE(24) === header.readUInt32BE(92)
    const pages = header.readUInt32BE(28)
    if (!isCounted || size >= pages * page) {
      return true
    }
    const beside = await pagesBeside(file, page)
    for (let one = Math.floor(size / page) + 1; one <= pages; one += 1) {
      if (!beside.has(one)) {
        return false
      }
    }
    return true
  } finally {
    await handle.close()
  }
}

/** Throws when it is there and cannot be read now, which says nothing of what is in it. */
export async function isFileWhole(name: string, file: string): Promise<boolean> {
  if (!(await stat(file)).isFile()) {
    return false
  }
  return name.endsWith('.db')
    ? isDatabaseWhole(file)
    : isTextWhole(name, await readFile(file, 'utf8'))
}
