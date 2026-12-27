import type { ActPoints } from './guide-acts'
import type { LevelingActId, LevelingStep } from './leveling-types'

type Turn = NonNullable<ActPoints['turn']>
type Taken = ReadonlySet<number> | null

/** The game shows the tree changed: nothing of the old one is held, and something of the new one is. */
export function isChanged(turn: Turn | undefined, taken: Taken): boolean {
  return (
    turn !== undefined &&
    taken !== null &&
    !turn.gone.some((id) => taken.has(id)) &&
    turn.came.some((id) => taken.has(id))
  )
}

/** The change of weapon an act already behind asked for and nobody made: the points to give back, and
 *  then the weapon. Without it the build does not work, so it stays the next step in any act. */
export function changeLeft(
  steps: readonly LevelingStep[],
  person: {
    readonly now: LevelingActId
    readonly isOver: boolean
    readonly taken: Taken
    readonly turns: ReadonlyMap<string, Turn>
  }
): LevelingStep | null {
  const { now, isOver, taken, turns } = person
  // A later change done says that this one is behind.
  const last = steps.findLastIndex(
    (step) => step.kind === 'points' && step.back > 0 && step.state !== 'later'
  )
  const open = steps
    .slice(Math.max(0, last))
    .filter((step) => step.act < now && step.state !== 'seen')
  const weapons = steps.filter((step) => step.kind === 'piece' && step.slot === 'weapon')
  const levelOf = ({ level }: LevelingStep): number => level ?? 0
  // A few points that move with the same weapon in hand are no change of it.
  const isOfWeapon = (turn: LevelingStep): boolean =>
    weapons.some((one) => levelOf(one) < levelOf(turn)) &&
    weapons.some((one) => levelOf(one) >= levelOf(turn))
  // At the end most of them did it long ago: only a point still held says otherwise.
  const isAsked = ({ id }: LevelingStep): boolean =>
    !isOver || (turns.get(id)?.gone.some((point) => taken?.has(point)) ?? false)
  const changes = open.filter(
    (step) => step.kind === 'points' && step.back > 0 && isOfWeapon(step) && isAsked(step)
  )
  for (const turn of changes) {
    const wanted =
      turn.state === 'later'
        ? turn
        : weapons.find(
            (one) => open.includes(one) && one.state === 'later' && levelOf(one) >= levelOf(turn)
          )
    if (wanted) {
      return wanted
    }
  }
  return null
}
