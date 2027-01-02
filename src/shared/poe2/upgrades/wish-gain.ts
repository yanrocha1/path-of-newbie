import type { Poe2WishGain } from '../engine/piece-wishes'
import type { DamageSkill } from '../engine/shown-numbers'
import type { Poe2UpgradeGain } from '../engine/upgrade-values'
import { worthOf } from './gain'

type Numbers = Readonly<Record<string, number>>
type Measured = {
  readonly before: Numbers
  readonly minion: boolean
  readonly skill?: DamageSkill
}
type Given = { readonly gain: Poe2UpgradeGain; readonly after: Numbers }

export const WORTH_LOOKING = 0.01
export const RESISTS = {
  fire: 'FireResist',
  cold: 'ColdResist',
  lightning: 'LightningResist'
} as const
const ELEMENTS = ['fire', 'cold', 'lightning'] as const
type Element = (typeof ELEMENTS)[number]

/** What it does is all known, even when it does nothing today because the limit was reached. */
export const PLAIN = /^\+[\d.]+% to (?:Fire|Cold|Lightning|all Elemental) Resistances?$/

export const changeIn = (
  { before }: Pick<Measured, 'before'>,
  { after }: Pick<Given, 'after'>,
  name: string
): number => (after[name] ?? before[name] ?? 0) - (before[name] ?? 0)

/** The elements that rise the most, together when they rise by the same. */
export function resistanceGain(
  all: Measured,
  one: Given,
  elements: readonly Element[]
): Extract<Poe2WishGain, { is: 'number' }> | null {
  const rises = elements.map((element) => changeIn(all, one, `=${RESISTS[element]}`))
  const by = Math.max(0, ...rises)
  return by >= 1
    ? {
        is: 'number',
        what: elements.filter((_, at) => rises[at] === by),
        minion: false,
        by,
        short: null
      }
    : null
}

/** One number the person knows; the whole toughness only when no other says it. */
export function worthGain(all: Measured, one: Given): Poe2WishGain {
  const { minion, skill } = all
  const damage = worthOf(one.gain, 'damage', minion)
  if (damage >= worthOf(one.gain, 'toughness', minion)) {
    const by = (minion ? one.gain.hits : one.gain.damage) ?? 0
    return { is: 'share', what: 'damage', minion, by, ...(skill !== undefined && { skill }) }
  }
  for (const [name, what] of [
    ['=Life', 'life'],
    ['=EnergyShield', 'shield']
  ] as const) {
    const by = changeIn(all, one, name)
    if (by >= 1) {
      return { is: 'number', what: [what], minion: false, by, short: null }
    }
  }
  const chaos = changeIn(all, one, '=ChaosResist')
  return (
    resistanceGain(all, one, ELEMENTS) ??
    (chaos >= 1
      ? { is: 'number', what: ['chaos'], minion: false, by: chaos, short: null }
      : { is: 'share', what: 'effectiveLife', minion: false, by: one.gain.toughness ?? 0 })
  )
}
