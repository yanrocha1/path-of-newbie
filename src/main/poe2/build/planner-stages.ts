import type { PlannerFile } from './planner-file'

export type PlannerStage = { readonly from: number; readonly to: number }
type Span = PlannerStage

const LAST_LEVEL = 100
/** More than this is no longer a choice a person can read. */
const MAX_STAGES = 10

/** Where something of the file begins or stops being used. */
function changes(spans: readonly Span[]): number[] {
  const at = new Set(spans.flatMap(({ from, to }) => [from, to + 1]))
  return [...at].filter((level) => level <= LAST_LEVEL).toSorted((a, b) => a - b)
}

/** Keeps the last and spreads the others evenly. */
function fewer(levels: readonly number[], limit: number): number[] {
  if (levels.length <= limit) {
    return [...levels]
  }
  const step = levels.length / limit
  return Array.from({ length: limit }, (_, index) => levels[Math.ceil((index + 1) * step) - 1] ?? 1)
}

export const isAt = (span: Span, level: number): boolean => span.from <= level && level <= span.to

/** The fewest levels in which everything of the file is seen at least once. */
function seeingAll(spans: readonly Span[]): number[] {
  const seen: number[] = []
  for (const { from, to } of spans.toSorted((a, b) => a.to - b.to)) {
    if ((seen.at(-1) ?? 0) < from) {
      seen.push(to)
    }
  }
  return seen
}

/** The level that tells what somebody of this one has: where the file has nothing, what it had last
 *  is still there. */
export function heldAt(spans: readonly Span[], level: number): number {
  const before = spans.flatMap(({ to }) => (to < level ? [to] : []))
  return before.length === 0 || spans.some((span) => isAt(span, level))
    ? level
    : Math.max(...before)
}

/** The levels to read the points, the gems and the items at, for somebody of this one. Not wearing
 *  any item of the file is a stage of its own; having no points or no gems is a hole in it. */
export function levelsHeld(
  { passives, skills, items }: Pick<PlannerFile, 'passives' | 'skills' | 'items'>,
  level: number
): { points: number; gems: number; items: number } {
  const held = heldAt([...passives, ...skills, ...items], level)
  return { points: heldAt(passives, held), gems: heldAt(skills, held), items: held }
}

/** What the file has at a level, to tell whether two of them are the same. */
function heldIn(file: PlannerFile, level: number): string {
  const at = levelsHeld(file, level)
  const some = (spans: readonly Span[], here: number): string =>
    spans.flatMap((span, index) => (isAt(span, here) ? [index] : [])).join()
  const supports = file.skills.flatMap((skill) => skill.supports)
  return [
    some(file.passives, at.points),
    some(file.skills, at.gems),
    some(supports, at.gems),
    some(file.items, at.items)
  ].join(';')
}

/** The stages of a file: where its gems or items change when its points change at almost every
 *  level, since a stage a level would be no stage at all. A stage has what the file has at its end,
 *  so what is used only for a while makes a stage end there, as long as there is room. */
export function stagesOf(
  file: PlannerFile,
  /** The levels where another phase of the guide begins: a stage always ends before each. */
  begins: readonly number[] = []
): readonly PlannerStage[] {
  const equipment = [...file.skills.flatMap((skill) => [skill, ...skill.supports]), ...file.items]
  const spans = [...file.passives, ...equipment]
  const first = Math.min(LAST_LEVEL, ...spans.map(({ from }) => from))
  const last = Math.max(first, ...spans.map(({ to }) => to))
  // Of each stretch in which nothing changes, only its end.
  const endOf = new Map<number, number>()
  let next = { end: last, holds: heldIn(file, last) }
  for (const level of changes(spans).toReversed()) {
    const end = level - 1
    if (end >= first && end < last) {
      const holds = heldIn(file, end)
      next = holds === next.holds ? next : { end, holds }
      endOf.set(end, next.end)
    }
  }
  const endsIn = (levels: readonly number[]): number[] => [
    ...new Set([...levels.flatMap((level) => endOf.get(level) ?? []), last])
  ]
  const changing = (some: readonly Span[]): number[] => changes(some).map((level) => level - 1)
  const all = endsIn(changing(spans))
  const ofEquipment = endsIn(changing(equipment))
  const wanted =
    all.length > MAX_STAGES && ofEquipment.length > 1 && ofEquipment.length <= MAX_STAGES
      ? ofEquipment
      : all
  const edges = begins.map((level) => level - 1).filter((end) => end >= first && end < last)
  const seen = endsIn(seeingAll(spans)).filter((end) => !edges.includes(end))
  const needed = [...edges, ...fewer(seen, MAX_STAGES - edges.length)]
  const others = wanted.filter((level) => !needed.includes(level))
  const room = MAX_STAGES - needed.length
  const ends = [...needed, ...(room > 0 ? fewer(others, room) : [])].toSorted((a, b) => a - b)
  return ends.map((to, index) => ({ from: index === 0 ? first : (ends[index - 1] ?? 0) + 1, to }))
}
