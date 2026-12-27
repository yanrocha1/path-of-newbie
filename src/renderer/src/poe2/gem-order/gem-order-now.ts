import { useMemo } from 'react'
import type { Poe2Build } from '../../../../shared/poe2/build'
import type { BuildSelection } from '../../../../shared/poe2/build/build-view'
import { mainGroupOf } from '../../../../shared/poe2/build/main-gem'
import { phaseShown, phasesOf } from '../../../../shared/poe2/build/phases'
import { gemOrder, gemsOfBuild, type GemOrder } from '../../../../shared/poe2/gem-order'
import { stageKey } from '../build/calculated'
import { useBuild } from '../build/current-build'
import { useOwnLevel } from '../build/shown-character'
import { EXAMPLE_GEMS } from '../data/example-build'
import { ownerOf } from '../playing/live-owner'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { gainsShown, useGemGains } from './gem-gains'
import { EXAMPLE_OWNER, placedIn, useGemMarks, useWhoPlays } from './gem-marks-store'

type Knows = {
  readonly level: number | null
  readonly gains?: ReadonlyMap<string, number>
  readonly placed?: ReadonlySet<string>
}

const ANY_LEVEL = { level: 1, until: 100 }

/** The order of the stage on the screen, and of no other. */
export function orderOf(build: Poe2Build, selection: BuildSelection, knows: Knows): GemOrder {
  const phases = phasesOf(build)
  const phase = phaseShown(phases, selection)
  const { skillSetId } = selection
  const stage =
    phase && phase.level !== null
      ? { level: phase.level, until: phase.until ?? ANY_LEVEL.until }
      : ANY_LEVEL
  return gemOrder({
    ...gemsOfBuild(build, skillSetId, { main: mainGroupOf(build, skillSetId), stage }),
    ...knows
  })
}

function exampleOrder(knows: Knows): GemOrder {
  return gemOrder({
    gems: EXAMPLE_GEMS.map(({ id, name, supports }, group) => ({
      id,
      name,
      enabled: true,
      group,
      supports: supports.map((support) => support.name)
    })),
    main: EXAMPLE_GEMS[0]?.id ?? null,
    ...knows
  })
}

export type ShownOrder = {
  readonly order: GemOrder
  /** Whose marks they are. */
  readonly owner: string
}

/** Null with no gems to put in order. */
export function useGemOrder(): ShownOrder | null {
  const source = usePoe2Preferences((state) => state.character)
  const build = useBuild((state) => state.build)
  const selection = useBuild((state) => state.selection)
  const buildKey = useBuild((state) => state.told?.key ?? '')
  const level = useOwnLevel()
  const who = useWhoPlays()
  const marks = useGemMarks((state) => state.marks)
  const shown = useGemGains((state) => state.shown)
  return useMemo(() => {
    if (source !== 'build') {
      const placed = placedIn(marks, EXAMPLE_OWNER, null)
      return { order: exampleOrder({ level: null, placed }), owner: EXAMPLE_OWNER }
    }
    if (!build || !selection) {
      return null
    }
    const owner = ownerOf(build)
    const order = orderOf(build, selection, {
      level,
      gains: gainsShown(shown, stageKey(buildKey, selection)),
      placed: placedIn(marks, owner, who)
    })
    return { order, owner }
  }, [source, build, selection, buildKey, level, who, marks, shown])
}
