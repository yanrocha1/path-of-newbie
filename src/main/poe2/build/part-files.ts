import { createHash } from 'node:crypto'
import {
  MOST_PARTS,
  orderParts,
  Poe2BuildError,
  reachOf,
  titleOfGuide,
  withOwnNames,
  type OrderedPart,
  type PartFacts,
  type PartLevelFrom,
  type PartReach,
  type Poe2BuildPart
} from '../../../shared/poe2/build'
import { cutAtWord } from '../../../shared/poe2/cut-at-word'
import { MAX_PLANNER_FILE_BYTES } from './build-limits'
import { buildOfPlanner, type PlannerBuild } from './planner-build'
import { readPlannerFile, type PlannerFile } from './planner-file'
import type { PlannerGameData } from './planner-game-data'
import { factsOf, joinPlanner, nameOfFile } from './planner-join'

const LONGEST_NAME = 80
const ENDING = 30

/** A file of a guide as it came. */
export type PartText = {
  readonly id: string
  readonly fileName: string
  /** The page that gave it, as in `guideOfPage`. */
  readonly guide: string
  readonly text: string
  /** When the file was made, where it is known. */
  readonly made?: number
}
/** One inside a build, kept whole so that phases can come, go or change their level later. */
export type PartFile = PartText & {
  readonly level: number
  readonly by: PartLevelFrom
  readonly used: boolean
}

const LEVEL_FROM: readonly unknown[] = [
  'file',
  'name',
  'points',
  'person'
] satisfies PartLevelFrom[]

function isPartFile(value: unknown): value is PartFile {
  const { id, fileName, guide, text, level, by, used }: Partial<Record<keyof PartFile, unknown>> =
    value && typeof value === 'object' ? value : {}
  return (
    [id, fileName, guide, text].every((one) => typeof one === 'string') &&
    String(text).length <= MAX_PLANNER_FILE_BYTES &&
    Number.isInteger(level) &&
    LEVEL_FROM.includes(by) &&
    typeof used === 'boolean'
  )
}

/** Undefined for a build that is of no such file, or whose list is damaged. */
export const partFilesIn = (value: unknown): readonly PartFile[] | undefined =>
  Array.isArray(value) && value.length > 0 && value.length <= MOST_PARTS && value.every(isPartFile)
    ? value
    : undefined

const flat = (text: string): string => text.replace(/[\p{C}\s]+/gu, ' ').trim()
/** Plain words of a site or of a file's author, for one line of a list. */
export const oneLine = (text: string): string => cutAtWord(flat(text), LONGEST_NAME)

/** The name of a phase. Its end tells which one it is, as in "... - Act 3", so a long one is cut in the
 *  middle. */
function nameOfPart(text: string): string {
  const name = flat(text)
  const at = name.length - ENDING
  const end = name.slice(at).replace(/^\S*\s+/, '')
  return name.length <= LONGEST_NAME || end.length === ENDING
    ? oneLine(name)
    : `${cutAtWord(name, LONGEST_NAME - end.length - 1, '…')} ${end}`
}

/** Which page of a site it is, without what changes from one visit to another. */
export function guideOfPage(address: string): string {
  try {
    const { protocol, hostname, pathname } = new URL(address)
    const page = pathname.replace(/\/+$/, '')
    return protocol === 'https:' && page.length > 1
      ? `${hostname.replace(/^www\./, '')}${page}`.slice(0, 300)
      : ''
  } catch {
    return ''
  }
}

/** The page a file says it is of: many write no `https://`. */
const guideInFile = (link = ''): string =>
  guideOfPage(link.trim().replace(/^(?:https?:\/\/)?(?=[\w-]+\.)/i, 'https://'))

/** The guide a file names; it throws for one that does not open. */
export const guideOfText = (text: string): string => guideInFile(readPlannerFile(text).link)

/** What a file brings, whatever its name, its guide and the way it is written. */
const markOf = ({ ascendancy, passives, skills, items }: PlannerFile): string =>
  createHash('sha256')
    .update(JSON.stringify([ascendancy, passives, skills, items]))
    .digest('hex')
    .slice(0, 20)

export function factsOfText(
  { id, fileName, guide, text, made }: PartText,
  game: PlannerGameData
): PartFacts {
  const file = readPlannerFile(text)
  const name = nameOfPart(file.name) || nameOfPart(nameOfFile(fileName))
  const of = { id, name, whole: file.name, fileName, guide: guide || guideInFile(file.link) }
  return {
    ...factsOf(file, of, game),
    mark: markOf(file),
    ...(made !== undefined && { made })
  }
}

/** Those in use as one file. One alone is read as it is: its level only counts once there is another. */
export function joinedParts(files: readonly PartFile[]): ReturnType<typeof joinPlanner> {
  const inUse = files.filter(({ used }) => used)
  return joinPlanner(
    inUse.map(({ text, level }) => ({
      file: readPlannerFile(text),
      level: inUse.length === 1 ? 1 : level
    }))
  )
}

export type PartsBuild = PlannerBuild & {
  readonly parts: readonly Poe2BuildPart[]
  readonly reach: PartReach | null
  readonly title: string
  /** The page they are of; not there when none says it. */
  readonly guide?: string
}

/** Several files of a guide as the one build the person plays. Those of another class are refused, and
 *  so are two for the same level: only the person can choose between them. */
export function buildOfParts(files: readonly PartFile[], game: PlannerGameData): PartsBuild {
  const facts = withOwnNames(files.map((file) => ({ ...file, ...factsOfText(file, game) })))
  const inUse = facts.filter(({ used }) => used).toSorted((a, b) => a.level - b.level)
  const last = inUse.at(-1)
  if (!last || files.length > MOST_PARTS) {
    throw new Poe2BuildError('bad-file', 'no phase to build with, or too many')
  }
  const classes = new Set(inUse.flatMap(({ className }) => className ?? []))
  if (classes.size > 1 || new Set(inUse.map(({ level }) => level)).size < inUse.length) {
    throw new Poe2BuildError('bad-file', 'these phases are not of one build')
  }
  const { file, begins } = joinedParts(files)
  const guide = (inUse.find((one) => one.guide) ?? facts.find((one) => one.guide))?.guide ?? ''
  return {
    ...buildOfPlanner(file, game, begins),
    parts: facts
      .map(({ id, name, level, by, points, used }) => ({ id, name, level, by, points, used }))
      .toSorted((a, b) => a.level - b.level || Number(b.used) - Number(a.used)),
    reach: reachOf(last),
    title: titleOfGuide(guide),
    ...(guide && { guide })
  }
}

/** One file by itself, at the level it says. */
export function aloneAs(part: PartText, game: PlannerGameData): PartFile {
  const [{ level, by }] = orderParts([factsOfText(part, game)]) as [OrderedPart]
  return { ...part, level, by, used: true }
}
