import { gemsIn } from '../build/build-view'
import type { Poe2Build, Poe2SkillGroup } from '../build/build-types'
import { gemOfGroup } from '../build/main-gem'
import type { Poe2PlannedGem } from '../build/planner-plan'
import type { AskedGem, GemOrderAsked } from './gem-order'

/** The levels of the phase, both included. */
type Stage = { readonly level: number; readonly until: number }

/** The level the guide brings a gem in, in the phase; undefined when it does not say. */
function broughtAt(
  planned: readonly Poe2PlannedGem[],
  { until }: Stage,
  name: string,
  skill?: string
): number | undefined {
  const spans = planned.filter(
    (one) => one.name === name && one.skill === skill && one.from <= until && one.to >= until
  )
  return spans.length > 0 ? Math.min(...spans.map(({ from }) => from)) : undefined
}

/** The skills of one phase of a build, as the order is asked for them. `main` is the group of the
 *  phase's main skill, by the rule every screen uses. */
export function gemsOfBuild(
  build: Poe2Build,
  skillSetId: string,
  { main, stage }: { readonly main: Poe2SkillGroup | null; readonly stage: Stage }
): Pick<GemOrderAsked, 'gems' | 'main'> {
  const groups = build.sets.skills.find(({ id }) => id === skillSetId)?.groups ?? []
  const plan = build.source.kind === 'planner' ? build.source.plan : null
  const planned = plan?.gems ?? []
  const gems = gemsIn(build, skillSetId).map((gem): AskedGem => {
    const group = groups.find(({ index }) => index === gem.group)
    const notes = (plan?.notes ?? []).filter(
      ({ kind, about, skill, from, to }) =>
        kind === 'gem' && about === gem.name && !skill && from <= stage.until && to >= stage.level
    )
    return {
      id: gem.id,
      name: gem.name,
      enabled: gem.enabled,
      group: gem.group,
      supports: gem.supports,
      ...(gem.givenBy && { givenBy: gem.givenBy }),
      // The app writes the planner's file as Path of Building's: only another file has the author's.
      isCounted: !plan && group?.includeInFullDps === true,
      notes: [...notes.map(({ text }) => text), ...(group?.label ? [group.label] : [])],
      from: broughtAt(planned, stage, gem.name),
      supportsFrom: gem.supports.map((support) => broughtAt(planned, stage, support, gem.name))
    }
  })
  const name = main && gemOfGroup(main)
  return {
    gems,
    main: gems.find((gem) => gem.group === main?.index && gem.name === name)?.id ?? null
  }
}
