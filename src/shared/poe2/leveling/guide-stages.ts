import { reachOfSource } from '../build/build-parts'
import { phasesOf, type BuildPhase } from '../build/phases'
import type { Poe2Build } from '../build'
import { ENDGAME_LEVEL, LAST_LEVEL } from './act-levels'

export type Stage = BuildPhase & { readonly level: number }

/** The stages with a place in the levels: said by the file, by the act in the title, or by being the
 *  last one. Any other cannot be tied to an act. */
export function stagesOf(build: Poe2Build): readonly Stage[] {
  const all = phasesOf(build)
  const timed = all.flatMap((phase): Stage[] =>
    phase.level === null ? [] : [{ ...phase, level: phase.level }]
  )
  const last = all.find((phase) => phase.final && phase.level === null)
  const highest = Math.max(ENDGAME_LEVEL, ...timed.map(({ level }) => level))
  return [
    ...timed.toSorted((a, b) => a.level - b.level),
    ...(last ? [{ ...last, level: Math.min(highest, LAST_LEVEL) }] : [])
  ]
}

/** A build whose stages have no levels is one stage: of the level its only file says, else its beginning
 *  or its end, by how far its points go. */
export function onlyStage(build: Poe2Build): Stage {
  const { sets, source } = build
  const [part, ...others] = source.kind === 'planner' ? (source.parts ?? []) : []
  const isSaid = part !== undefined && others.length === 0 && part.by !== 'points'
  // Its points end long before the endgame: it is the first phase, and not the last.
  const isEarly = !isSaid && (reachOfSource(source)?.level ?? LAST_LEVEL) < ENDGAME_LEVEL
  const weaponSet = sets.items.find(({ id }) => id === sets.activeItemSetId)?.weaponSet
  return {
    key: String(sets.activeTreeIndex),
    level: isSaid ? part.level : isEarly ? 1 : ENDGAME_LEVEL,
    until: null,
    lastLevel: null,
    final: !isSaid && !isEarly,
    title: '',
    selection: {
      itemSetId: sets.activeItemSetId,
      weaponSet: weaponSet === 2 ? 2 : 1,
      skillSetId: sets.activeSkillSetId,
      treeIndex: sets.activeTreeIndex
    },
    configSetId: sets.activeConfigSetId
  }
}

/** Null when nothing says it: the plan then takes the build as the end of the way. */
export function guideBegins(build: Poe2Build): number | null {
  const [first = onlyStage(build)] = stagesOf(build)
  const isSaid = phasesOf(build).some(({ level }) => level === first.level) || !first.final
  return isSaid ? first.level : null
}
