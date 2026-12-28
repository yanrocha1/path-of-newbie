import { phaseAtLevel, type BuildPhase } from '../build/phases'

/** By point: the level the person was when it went in, as the game's log tells it. A point missing here
 *  was never told, or was marked by hand. */
export type EnteredAt = Readonly<Record<number, number>>

/** For each point, the stages of the build by how near they are to when it went in: the build of that
 *  time says in which set it was put, whatever a later stage does with it. Without that, to now. */
export function stagesFor(
  phases: readonly BuildPhase[],
  stage: number,
  enteredAt: EnteredAt = {}
): (id: number) => readonly number[] {
  const all = phases.length > 0 ? phases.map((_, at) => at) : [0]
  const near = all.map((at) => [...all.slice(at), ...all.slice(0, at).toReversed()])
  return (id) => {
    const level = enteredAt[id]
    const own = level === undefined ? null : phaseAtLevel(phases, level)
    return near[own ? phases.indexOf(own) : stage] ?? all
  }
}
