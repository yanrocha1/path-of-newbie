import { savedSelection, type BuildSelection, type Poe2Build } from '../../../shared/poe2/build'
import { engineSelection } from '../../../shared/poe2/build/phases'
import type { PathNumbers } from '../../../shared/poe2/paths'
import { withStage } from '../build-tools/at-level'
import type { BuildMeasurer } from '../build-tools/measure-build'
import { pathNumbers } from '../build-tools/told-numbers'
import type { ReadBuild } from '../build/build-files'

/** One build at one of its stages. */
export type ToMeasure = {
  readonly build: Poe2Build
  readonly xml: string
  readonly selection: BuildSelection
}
/** All a comparison needs from an engine; the tests give a pretend one. Null when it could not. */
export type PathMeter = (one: ToMeasure) => Promise<PathNumbers | null>

const MOST_TIME_MS = 60_000

/** By the same measuring the AI's tools have, so the two never say different numbers of one build. */
export function engineMeter({ measure }: Pick<BuildMeasurer, 'measure'>): PathMeter {
  return async ({ build, xml, selection }) => {
    const { configSet, level } = engineSelection(build, selection)
    const at = withStage(
      { build, xml },
      {
        selection,
        configSet: String(configSet ?? build.sets.activeConfigSetId),
        level: level ?? build.character.level
      }
    )
    const measured = await measure(at, AbortSignal.timeout(MOST_TIME_MS))
    return 'reason' in measured
      ? null
      : pathNumbers({ of: 'build', build: at.build }, measured, { name: '', draft: '' })
  }
}

/** Null when one of them could not be: two numbers taken in different ways are not compared. */
export async function measureBoth(
  measure: PathMeter | null,
  sides: readonly (ReadBuild | null)[],
  stage: BuildSelection | null
): Promise<readonly [PathNumbers, PathNumbers] | null> {
  const found: PathNumbers[] = []
  for (const side of sides) {
    const numbers =
      measure &&
      side &&
      (await measure({ ...side, selection: stageIn(side.build, stage) }).catch((error: unknown) => {
        console.error('[poe2] a path was not measured', error)
        return null
      }))
    if (!numbers) {
      return null
    }
    found.push(numbers)
  }
  return [found[0]!, found[1]!]
}

/** The stage the person looks at, while the path still has it. */
function stageIn(build: Poe2Build, stage: BuildSelection | null): BuildSelection {
  const { sets } = build
  return stage &&
    sets.items.some(({ id }) => id === stage.itemSetId) &&
    sets.skills.some(({ id }) => id === stage.skillSetId) &&
    sets.trees[stage.treeIndex - 1]
    ? stage
    : savedSelection(build)
}
