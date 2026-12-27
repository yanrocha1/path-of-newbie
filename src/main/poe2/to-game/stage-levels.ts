import { saidLevel, type Poe2Build } from '../../../shared/poe2/build'
import { phasesOf, type BuildPhase } from '../../../shared/poe2/build/phases'
import { savedSelection, type BuildSelection } from '../../../shared/poe2/build/build-view'

const FIRST_LEVEL = 1
const LAST_LEVEL = 100

export type LevelledStage = {
  readonly from: number
  readonly to: number
  readonly selection: BuildSelection
}

/** The build's stages with the levels each one is for. The file has nothing but levels to tell them
 *  apart, so one whose level nobody says stays out, by its title. */
export function levelledStages(build: Poe2Build): {
  readonly stages: readonly LevelledStage[]
  readonly unsaid: readonly string[]
} {
  const saved = savedSelection(build)
  const whole = { from: FIRST_LEVEL, to: LAST_LEVEL, selection: saved }
  const phases = phasesOf(build)
  const isSaved = (phase: BuildPhase): boolean =>
    phase.selection.treeIndex === saved.treeIndex &&
    phase.selection.skillSetId === saved.skillSetId &&
    phase.selection.itemSetId === saved.itemSetId
  const byLevel = new Map<number, BuildPhase>()
  const unsaid: string[] = []
  let before: BuildPhase | null = null
  for (const phase of phases) {
    const highest = Math.max(0, ...byLevel.keys())
    // The last stage goes on from where the one before says it ends; else, from the level the
    // character has in it.
    const said: number | null =
      phase.level ??
      (phase.final && before?.lastLevel ? before.lastLevel + 1 : null) ??
      (isSaved(phase) ? saidLevel(build) : null)
    const isRight =
      said !== null &&
      said >= FIRST_LEVEL &&
      said <= LAST_LEVEL &&
      (phase.level !== null || said > highest)
    if (!isRight || (byLevel.has(said) && !isSaved(phase))) {
      unsaid.push(phase.title)
      continue
    }
    const other = byLevel.get(said)
    if (other) {
      unsaid.push(other.title)
    }
    byLevel.set(said, phase)
    before = phase
  }
  const levels = [...byLevel].toSorted(([a], [b]) => a - b)
  if (levels.length === 0) {
    const others = phases.filter((phase) => !isSaved(phase)).map(({ title }) => title)
    return { stages: [whole], unsaid: others }
  }
  return {
    stages: levels.map(([from, { selection, until }], index) => {
      const next = levels[index + 1]?.[0]
      return {
        from,
        to: next === undefined ? Math.max(from, until ?? LAST_LEVEL) : next - 1,
        selection
      }
    }),
    unsaid
  }
}

/** The stretches of stages, one after the other, in which something is there and is the same: a text
 *  tells what it is like in a stage, and false that it is not in it. */
export function staysOf(
  stages: readonly LevelledStage[],
  inStage: (index: number) => string | boolean
): { from: number; to: number; first: number; last: number }[] {
  const stays: { from: number; to: number; first: number; last: number }[] = []
  for (const [index, { from, to }] of stages.entries()) {
    const like = inStage(index)
    if (like === false) {
      continue
    }
    const current = stays.at(-1)
    if (current?.last === index - 1 && inStage(index - 1) === like) {
      current.to = to
      current.last = index
    } else {
      stays.push({ from, to, first: index, last: index })
    }
  }
  return stays
}

export const overlaps = (
  a: { from: number; to: number },
  b: { from: number; to: number }
): boolean => a.from <= b.to && b.from <= a.to
