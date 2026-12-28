import { createHash } from 'node:crypto'
import { rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { renameFileWithWindowsRetryAsync } from '../../../shared/file-write/windows-retry-file-operations'
import {
  joinedShots,
  SHOT_NUMBERS,
  SHOT_REASONS,
  type CharacterShot
} from '../../../shared/poe2/live/character-shots'
import type { WornPiece } from '../../../shared/poe2/live'
import { eraseFromCopies } from '../saved-data/erase-from-copies'
import { readText } from '../saved-data/held-files'
import { SHOTS_FILE } from '../saved-data/saved-files'
import { pileOf } from './piece-piles'

const VERSION = 1
/** More than anybody plays; the one untouched for longest leaves first. */
const MOST_CHARACTERS = 30

/** What a character is made of at one moment. */
export type ShotOf = {
  readonly level: number
  /** Which build. */
  readonly build: string
  readonly stage: string
  readonly pieces: readonly WornPiece[]
  readonly points: readonly number[]
}
type KeptShot = CharacterShot & {
  readonly stage: string
  readonly build: string
  /** Stand for the pieces and the points, to tell when they change. */
  readonly worn: string
  readonly taken: string
}
type Book = Readonly<Record<string, readonly KeptShot[]>>

const short = (of: unknown): string =>
  createHash('sha256').update(JSON.stringify(of)).digest('hex').slice(0, 16)
const marksOf = ({ build, stage, pieces, points }: ShotOf) => ({
  build: short(build),
  stage: short([build, stage]),
  worn: short(pieces),
  taken: short(points)
})

const isRecord = (raw: unknown): raw is Record<string, unknown> =>
  typeof raw === 'object' && raw !== null && !Array.isArray(raw)
const isNumber = (raw: unknown): raw is number => typeof raw === 'number' && Number.isFinite(raw)

function readShot(raw: unknown): KeptShot[] {
  if (!isRecord(raw) || !isNumber(raw.at) || !isNumber(raw.level) || !isRecord(raw.numbers)) {
    return []
  }
  const { at, level, numbers, pieces, build, stage, worn, taken, why, pointsOfBuild } = raw
  const { damageOf, damageSkill } = raw
  return [
    {
      at,
      level,
      why: SHOT_REASONS.find((one) => one === why) ?? 'first',
      pieces: isNumber(pieces) ? pieces : 0,
      numbers: Object.fromEntries(
        SHOT_NUMBERS.flatMap((id) => (isNumber(numbers[id]) ? [[id, numbers[id]]] : []))
      ),
      damageOf: damageOf === 'minions' || damageOf === 'oneMinion' ? damageOf : 'player',
      ...((typeof damageSkill === 'string' || damageSkill === null) && { damageSkill }),
      ...(pointsOfBuild === true && { pointsOfBuild }),
      build: String(build),
      stage: String(stage),
      worn: String(worn),
      taken: String(taken)
    }
  ]
}

function readBook(text: string): Book {
  const saved: unknown = JSON.parse(text)
  return isRecord(saved) && saved.version === VERSION && isRecord(saved.characters)
    ? Object.fromEntries(
        Object.entries(saved.characters).map(([id, shots]) => [
          id,
          Array.isArray(shots) ? shots.flatMap(readShot) : []
        ])
      )
    : {}
}

/** The same moment is written over: the last shot is always how the character is now, and the one
 *  before it how they were just before the change. */
function withShot(shots: readonly KeptShot[], next: KeptShot): readonly KeptShot[] {
  const last = shots.at(-1)
  const isSame = (one: KeptShot | undefined): boolean =>
    one !== undefined &&
    one.level === next.level &&
    one.stage === next.stage &&
    one.worn === next.worn
  if (!last) {
    return [{ ...next, why: 'first' }]
  }
  const { at, why } = last
  if (isSame(last)) {
    return [...shots.slice(0, -1), { ...next, at, why }]
  }
  const before = shots.at(-2)
  if (before && isSame(before)) {
    // The piece was taken back: as if it had never been put on.
    return [...shots.slice(0, -2), { ...next, at: before.at, why: before.why }]
  }
  const reason =
    last.build !== next.build
      ? 'build'
      : last.stage !== next.stage
        ? 'stage'
        : last.level !== next.level
          ? 'level'
          : 'piece'
  return joinedShots([...shots, { ...next, why: reason }])
}

const seen = (shot: KeptShot): CharacterShot => {
  const { at, why, level, pieces, numbers, damageOf, damageSkill, pointsOfBuild } = shot
  return {
    at,
    why,
    level,
    pieces,
    numbers,
    damageOf,
    ...(damageSkill !== undefined && { damageSkill }),
    ...(pointsOfBuild && { pointsOfBuild })
  }
}

/** The short portraits of each character, only on this PC. */
export function shotBook(folder: string) {
  const file = path.join(folder, SHOTS_FILE)
  let work: Promise<unknown> = Promise.resolve()

  async function read(): Promise<Book> {
    try {
      return readBook(await readText(file))
    } catch (error) {
      if (error instanceof SyntaxError || (error as NodeJS.ErrnoException).code === 'ENOENT') {
        return {}
      }
      // Held by another program: taken for empty, the next shot would erase the others.
      throw error
    }
  }
  function next<T>(job: () => Promise<T>): Promise<T> {
    const mine = work.then(job)
    work = mine.catch(() => {})
    return mine
  }

  return {
    /** Whether there already is one of exactly this. */
    has: (character: string, of: ShotOf): Promise<boolean> =>
      next(async () => {
        const last = (await read())[pileOf(character)]?.at(-1)
        const { stage, worn, taken } = marksOf(of)
        return (
          last?.level === of.level &&
          // One of before the skill was kept is made again, and written over.
          (last.numbers.damage === undefined || last.damageSkill !== undefined) &&
          last.stage === stage &&
          last.worn === worn &&
          last.taken === taken
        )
      }),
    add: (
      character: string,
      of: ShotOf,
      numbers: Pick<
        CharacterShot,
        'numbers' | 'damageOf' | 'damageSkill' | 'pieces' | 'pointsOfBuild'
      >
    ): Promise<void> =>
      next(async () => {
        const id = pileOf(character)
        const { [id]: mine = [], ...others } = await read()
        const shot: KeptShot = {
          at: Date.now(),
          why: 'first',
          level: of.level,
          ...numbers,
          ...marksOf(of)
        }
        const rest = Object.entries(others).slice(-(MOST_CHARACTERS - 1))
        const characters = { ...Object.fromEntries(rest), [id]: withShot(mine, shot) }
        await writeFile(`${file}.tmp`, JSON.stringify({ version: VERSION, characters }))
        await renameFileWithWindowsRetryAsync(`${file}.tmp`, file)
      }),
    of: (character: string): Promise<readonly CharacterShot[]> =>
      next(async () => ((await read())[pileOf(character)] ?? []).map(seen)),
    forget: (): Promise<void> =>
      next(async () => {
        for (const one of [`${file}.tmp`, file]) {
          await rm(one, { force: true, maxRetries: 5, retryDelay: 100 })
        }
        await eraseFromCopies(folder, [SHOTS_FILE])
      })
  }
}
