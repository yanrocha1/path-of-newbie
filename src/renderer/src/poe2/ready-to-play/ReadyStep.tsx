import type { AiAccessMode } from '../../../../shared/poe2/ai-access'
import { AccessChoice } from './AccessChoice'
import { isWanted, useReadyDraft, wantThing } from './ready-draft'
import { ThingRows } from './ThingRows'
import type { Known, ShownThing, ThingId } from './things'
import { useFilterLook } from './use-things'

/** Everything on, for the person to turn off what they do not want before going on. */
export function ReadyToPlayStep(props: {
  known: Known
  things: readonly ShownThing[]
  failed: readonly ThingId[]
  disabled: boolean
}): React.JSX.Element {
  const { known, things, failed, disabled } = props
  const { wants, access } = useReadyDraft()
  useFilterLook()
  return (
    <>
      <ThingRows
        rows={things.map((thing) => ({ id: thing.id, isOn: isWanted(thing, wants) }))}
        known={known}
        failed={failed}
        disabled={disabled}
        onTurn={wantThing}
      />
      <AccessChoice
        picked={access}
        onPick={(mode: AiAccessMode) => useReadyDraft.setState({ access: mode })}
      />
    </>
  )
}
