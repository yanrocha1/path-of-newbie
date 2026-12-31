import type { Poe2BuildAsks, Poe2CheckUp, Poe2CheckUpFinding } from '../../../shared/poe2/engine'
import type { BrokenStep } from '../../../shared/poe2/improve'
import type { brokenSteps } from '../../../shared/poe2/improve/broken-steps'
import { needAt } from '../../../shared/poe2/live/look-ahead'

type Broken = ReturnType<typeof brokenSteps>

/** A skill to be turned off asks for nothing meanwhile: only what still asks for the attribute does. */
export async function withoutTurnedOff(
  checkUp: Poe2CheckUp,
  level: number,
  brokenIn: (checkUp: Poe2CheckUp) => Broken,
  readAsks: () => Promise<Poe2BuildAsks | null>
): Promise<Broken> {
  const found = brokenIn(checkUp)
  const off = found.steps.flatMap((step) => (step.kind === 'spirit' ? step.off : []))
  const isOff = (one: Poe2CheckUpFinding | BrokenStep): boolean =>
    one.kind === 'attribute' && !!one.by && 'gem' in one.by && off.includes(one.by.gem)
  if (!found.steps.some(isOff)) {
    return found
  }
  const asks = await readAsks()
  const others = asks?.plain && {
    ...asks,
    gems: asks.gems.filter(({ name }) => !off.includes(name))
  }
  const findings = checkUp.findings.flatMap((one): readonly Poe2CheckUpFinding[] => {
    if (one.kind !== 'attribute' || !isOff(one)) {
      return [one]
    }
    const { by: _, ...rest } = one
    const { need, by } = others ? needAt(others, one.attribute, level) : { need: 0, by: null }
    return need > one.now ? [{ ...rest, need, ...(by && { by }) }] : []
  })
  return brokenIn({ ...checkUp, findings })
}
