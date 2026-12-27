import type { Poe2CalculatedStats } from '../../../../shared/poe2/engine'
import { stageKey, useCalculated } from './calculated'
import { useBuild } from './current-build'

/** What the Build says of the stage beyond its main numbers. Null is not known. */
export type BuildNumbers = {
  /** One minion's, and not the person's, when the main skill is a minion's. */
  ofMinion: boolean
  critChance: number | null
  uses: number | null
  effectiveLife: number | null
  armour: number | null
  evasion: number | null
  /** Damage of the skills that count in the total, by their name. */
  skills: ReadonlyMap<string, number>
}

const NOT_KNOWN: BuildNumbers = {
  ofMinion: false,
  critChance: null,
  uses: null,
  effectiveLife: null,
  armour: null,
  evasion: null,
  skills: new Map()
}

function round(value: number | null, places = 0): number | null {
  return value === null || !Number.isFinite(value) ? null : Number(value.toFixed(places))
}

export function buildNumbers({ offence, defences }: Poe2CalculatedStats): BuildNumbers {
  return {
    ofMinion: offence.damageSource === 'minion',
    critChance: round(offence.critChance, 1),
    uses: round(offence.speed, 2),
    effectiveLife: round(defences.totalEhp),
    armour: round(defences.armour),
    evasion: round(defences.evasion),
    skills: new Map(
      offence.skills.flatMap(({ name, dps }) => {
        const damage = round(dps)
        return damage ? [[name, damage] as const] : []
      })
    )
  }
}

/** Those of the stage on the screen, and of no other. */
export function useBuildNumbers(): BuildNumbers {
  const stage = useBuild(({ told, selection }) =>
    told && selection ? stageKey(told.key, selection) : null
  )
  const stats = useCalculated((state) => (state.of === stage ? state.stats : null))
  return stats ? buildNumbers(stats) : NOT_KNOWN
}
