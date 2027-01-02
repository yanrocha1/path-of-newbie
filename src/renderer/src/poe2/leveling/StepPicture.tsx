import type { LevelingStep } from '../../../../shared/poe2/leveling'
import { useShownCharacter } from '../build/shown-character'
import { lookOf, StepDrawing } from './StepDrawing'

/** What a step is about, in the same round place for all of them. The name goes beside it. */
export function StepPicture({ step }: { step: LevelingStep }): React.JSX.Element {
  return (
    <span className={`lv-picture is-${step.kind}`} aria-hidden="true">
      <StepDrawing look={lookOf(step)} character={useShownCharacter()} />
    </span>
  )
}
