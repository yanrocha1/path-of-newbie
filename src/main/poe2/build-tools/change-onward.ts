import { applyChanges, type ChangedBuild, type ChangeSources } from './apply-changes'
import { laterStages, stageNow, withStage, type Stage, type TextAndBuild } from './at-level'
import type { BuildChange } from './read-changes'
import { ToolRefused } from './tool-refused'

/** What of a stage each change is in. A piece is of the stage it is worn in, a gem's level grows by
 *  itself, and the rest is of the whole build. */
const PART: Partial<Record<BuildChange['kind'], 'treeIndex' | 'skillSetId'>> = {
  ascendancy: 'treeIndex',
  point: 'treeIndex',
  support: 'skillSetId',
  skill: 'skillSetId'
}

/** The changes in the stage in use and also in the later ones, so that the build does not go back to
 *  what it was some levels ahead. What the person already played stays as it was. */
export async function changeOnward(
  made: TextAndBuild,
  changes: readonly BuildChange[],
  sources: ChangeSources,
  level: number | null,
  signal: AbortSignal
): Promise<ChangedBuild> {
  const first = await applyChanges(made, changes, sources, signal)
  const later = level === null ? [] : laterStages(made.build, level)
  if (later.length === 0) {
    return first
  }
  const here = stageNow(first.build)
  const done = {
    treeIndex: new Set([here.selection.treeIndex]),
    skillSetId: new Set([here.selection.skillSetId])
  }
  const isDone = (part: keyof typeof done, { selection }: Stage): boolean =>
    part === 'treeIndex'
      ? done.treeIndex.has(selection.treeIndex)
      : done.skillSetId.has(selection.skillSetId)
  let now: TextAndBuild = first
  let reached = 0
  let missed = 0
  for (const stage of later) {
    const mine = changes.filter(({ kind }) => {
      const part = PART[kind]
      return part !== undefined && !isDone(part, stage)
    })
    if (mine.length > 0) {
      now = withStage(now, stage)
    }
    for (const change of mine) {
      try {
        now = await applyChanges(now, [change], sources, signal)
        reached += 1
      } catch (error) {
        if (!(error instanceof ToolRefused) || signal.aborted) {
          throw error
        }
        missed += 1
      }
    }
    done.treeIndex.add(stage.selection.treeIndex)
    done.skillSetId.add(stage.selection.skillSetId)
  }
  const { xml, build } = withStage(now, here)
  return {
    ...first,
    xml,
    build,
    notes: [
      ...first.notes,
      ...(reached > 0
        ? ['The later stages of the build changed too; the earlier ones are as they were.']
        : []),
      ...(missed > 0
        ? [
            `${missed} of these changes did not fit a later stage, which has other skills or points: look at it when the player gets there.`
          ]
        : [])
    ]
  }
}
