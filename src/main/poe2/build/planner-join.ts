import { LAST_LEVEL, type PartFacts } from '../../../shared/poe2/build'
import { levelsInName } from '../../../shared/poe2/build/build-parts'
import { whoIn } from './planner-build'
import type { PlannerEntry, PlannerFile, PlannerSkill } from './planner-file'
import type { PlannerGameData } from './planner-game-data'
import { heldAt, isAt } from './planner-stages'

/** Later than this the points of a file do not begin with the character. */
const BEGINNING = 2
/** A file with this many different levels in its points tells the way, and not one moment. */
const A_WAY = 3

/** No author writes a longer name, and a file may bring anything. */
const LONGEST_READ = 1000

const firstOf = (entries: readonly PlannerEntry[]): number =>
  Math.min(LAST_LEVEL + 1, ...entries.map(({ from }) => from))

/** The first level written in the file. A list that is there at every level says nothing. */
function levelInFile({ passives, skills, items }: PlannerFile): number | null {
  const isWay = new Set(passives.map(({ from }) => from)).size >= A_WAY
  for (const list of [passives, skills, items]) {
    const first = firstOf(list)
    if (first > BEGINNING && first <= LAST_LEVEL) {
      return first
    }
  }
  return isWay ? 1 : null
}

/** The points of the tree the file ends with, each once, without those of the ascendancy. */
function pointsAtTheEnd({ passives }: PlannerFile, game: PlannerGameData): number {
  const last = heldAt(passives, LAST_LEVEL)
  const ids = passives.flatMap((passive) => {
    const node = game.nodes.get(passive.id)
    const isOfTree = !node || (node.ascendancy === null && !game.starts.has(node.id))
    return isAt(passive, last) && isOfTree ? [passive] : []
  })
  const inSet = (set: 0 | 1 | 2): number =>
    new Set(ids.filter(({ weaponSet }) => weaponSet === set).map(({ id }) => id)).size
  // The same reward is spent once in each set of weapons.
  return inSet(0) + Math.max(inSet(1), inSet(2))
}

export const nameOfFile = (fileName: string): string =>
  fileName
    .replace(/\.build$/i, '')
    // The browser's mark on a second download.
    .replace(/\s*\(\d+\)$/, '')
    .replace(/_+/g, ' ')
    .trim()

/** What a file says of itself as a phase of a guide. */
export function factsOf(
  parts: PlannerFile,
  {
    id,
    name,
    whole = name,
    fileName,
    guide
  }: {
    id: string
    name: string
    /** Before it was cut to fit a line: what it says of levels may be past the cut. */
    whole?: string
    fileName: string
    guide: string
  },
  game: PlannerGameData
): PartFacts {
  const file = nameOfFile(fileName)
  const [byName, byFile] = [whole, file].map((said) => levelsInName(said.slice(0, LONGEST_READ)))
  const lastInFile = Math.max(
    0,
    ...[...parts.passives, ...parts.skills, ...parts.items].map(({ to }) => to)
  )
  return {
    id,
    name,
    file,
    guide,
    ...whoIn(parts, game),
    points: pointsAtTheEnd(parts, game),
    fileLevel: levelInFile(parts),
    nameLevel: byName?.from ?? byFile?.from ?? null,
    lastLevel: lastInFile < LAST_LEVEL ? lastInFile : (byName?.to ?? byFile?.to ?? null)
  }
}

type Span = { readonly from: number; readonly to: number }

const clipped = <T extends PlannerEntry>(entries: readonly T[], { from, to }: Span): T[] =>
  entries.flatMap((entry) =>
    entry.to < from || entry.from > to
      ? []
      : [{ ...entry, from: Math.max(from, entry.from), to: Math.min(to, entry.to) }]
  )

/** What a phase has of a list between two levels, and the one level it is all read at when the list
 *  was over before the phase begins, or the whole file is of later levels: the person moved it. */
function within<T extends PlannerEntry>(
  entries: readonly T[],
  span: Span,
  isLater: boolean
): { readonly entries: T[]; readonly heldFrom: number | null } {
  const inside = clipped(entries, span)
  const isOver = entries.some(({ to }) => to < span.from)
  if (inside.length > 0 || (!isOver && !isLater)) {
    return { entries: inside, heldFrom: null }
  }
  const held = isOver ? heldAt(entries, span.from) : firstOf(entries)
  return {
    entries: entries.flatMap((entry) => (isAt(entry, held) ? [{ ...entry, ...span }] : [])),
    heldFrom: held
  }
}

function skillsWithin(skills: readonly PlannerSkill[], span: Span, isLater: boolean) {
  const { entries, heldFrom } = within(skills, span, isLater)
  return entries.map((skill): PlannerSkill => ({
    ...skill,
    supports:
      heldFrom === null
        ? clipped(skill.supports, { from: skill.from, to: skill.to })
        : skill.supports.flatMap((one) => (isAt(one, heldFrom) ? [{ ...one, ...span }] : []))
  }))
}

function phaseWithin({ passives, skills, items }: PlannerFile, span: Span) {
  const isLater = firstOf([...passives, ...skills, ...items]) > span.to
  return {
    passives: within(passives, span, isLater).entries,
    skills: skillsWithin(skills, span, isLater),
    items: within(items, span, isLater).entries
  }
}

/** Several files of a guide as one: each counts from its own level until the next one begins. The one
 *  before is not lost, only over: its points, gems and pieces give way to those of the next. */
export function joinPlanner(
  phases: readonly { readonly file: PlannerFile; readonly level: number }[]
): { readonly file: PlannerFile; readonly begins: readonly number[] } {
  const inOrder = phases.toSorted((a, b) => a.level - b.level)
  const parts = inOrder.map(({ file, level }, at) =>
    phaseWithin(file, { from: level, to: (inOrder[at + 1]?.level ?? LAST_LEVEL + 1) - 1 })
  )
  const files = inOrder.map(({ file }) => file).toReversed()
  return {
    begins: inOrder.slice(1).map(({ level }) => level),
    file: {
      name: files[0]?.name ?? '',
      // The first ones may come before it is chosen.
      ascendancy: files.find(({ ascendancy }) => ascendancy)?.ascendancy ?? null,
      passives: parts.flatMap(({ passives }) => passives),
      skills: parts.flatMap(({ skills }) => skills),
      items: parts.flatMap(({ items }) => items)
    }
  }
}
