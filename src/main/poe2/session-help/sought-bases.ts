import type { Poe2Build } from '../../../shared/poe2/build'
import { officialBase } from '../../../shared/poe2/build/game-names'
import { phasesOf } from '../../../shared/poe2/build/phases'
import { onBody, OWN_SLOTS, type OwnSlot } from '../../../shared/poe2/live'
import { familyOf, type BaseList, type ItemBase } from './base-list'
import type { SureClass } from './filter-rules'
import type { HelpedPerson } from './piece-statuses'
import { ownIn, wantedPieces, type Wanted } from './wanted-pieces'

const ARMOUR_OF = {
  'Body Armour': ['Body Armours'],
  Boots: ['Boots'],
  Gloves: ['Gloves'],
  Helmet: ['Helmets']
} as const satisfies Partial<Record<OwnSlot, readonly SureClass[]>>
const OFFHANDS: readonly SureClass[] = [
  'Bucklers',
  'Crest Shields',
  'Foci',
  'Quivers',
  'Targes',
  'Tower Shields'
]
const WEAPONS: readonly SureClass[] = [
  'Bows',
  'Crossbows',
  'Daggers',
  'One Hand Maces',
  'One Hand Swords',
  'Quarterstaves',
  'Sceptres',
  'Spears',
  'Staves',
  'Talismans',
  'Traps',
  'Two Hand Maces',
  'Two Hand Swords',
  'Wands'
]
const BOTH_HANDS: readonly SureClass[] = [
  'Crossbows',
  'Quarterstaves',
  'Staves',
  'Two Hand Maces',
  'Two Hand Swords'
]
const HANDS: readonly OwnSlot[] = ['Weapon 1', 'Weapon 2', 'Weapon 1 Swap', 'Weapon 2 Swap']
export const TIERED: readonly SureClass[] = [
  ...Object.values(ARMOUR_OF).flat(),
  ...OFFHANDS,
  ...WEAPONS
]

/** The sets of pieces of the stage of now and of the next one. */
function setsNowAndNext(build: Poe2Build, now: string, level: number | null): readonly string[] {
  const phases = phasesOf(build).map((phase) => ({
    level: phase.level,
    set: phase.selection.itemSetId
  }))
  const at = Math.max(
    phases.findIndex(({ set }) => set === now),
    phases.findLastIndex((one) => one.set === now && (one.level ?? 0) <= (level ?? 0))
  )
  const next = at < 0 ? undefined : phases.slice(at + 1).find(({ set }) => set !== now)
  return next ? [now, next.set] : [now]
}

/** What must stay in sight for the build, now and at its next stage. */
export type Sought = {
  /** The bases the build has, whatever the person wears. */
  readonly exact: ReadonlySet<string>
  /** Others worth a look when they are magic or rare. */
  readonly like: ReadonlySet<string>
  /** Of a kind the build uses, or that the person wears; and all of a place the build says nothing of. */
  readonly used: ReadonlySet<string>
}

export function soughtBases(who: HelpedPerson, wanted: readonly Wanted[], bases: BaseList): Sought {
  const { build, level, worn } = who
  const [now, next] = setsNowAndNext(build, who.itemSetId, level)
  const later =
    next === undefined
      ? []
      : wantedPieces({ build, itemSetId: next, level, worn, statuses: {}, bases })
  const sets = [now!, ...(next === undefined ? [] : [next])]
  const slotsOf = (set: string) => build.sets.items.find(({ id }) => id === set)?.slots ?? {}
  const basesOf = (set: string): Partial<Record<OwnSlot, ItemBase>> => {
    const slots = slotsOf(set)
    return Object.fromEntries(
      OWN_SLOTS.flatMap((slot) => {
        const goal = slots[slot]
        const base = goal && bases.get(officialBase(goal.base || goal.name) ?? '')
        return base ? [[slot, base]] : []
      })
    )
  }
  const goals = sets.map(basesOf)
  const unsaid = new Set<SureClass>(
    goals.flatMap((of, at): SureClass[] => {
      const slots = slotsOf(sets[at]!)
      // Something is there, by a name the app does not know: it may be of any kind.
      const isStrange = HANDS.some((slot) => slots[slot] && !of[slot])
      const main = of['Weapon 1']
      const saysHands =
        main !== undefined && (of['Weapon 2'] !== undefined || BOTH_HANDS.includes(main.itemClass))
      return [
        ...(Object.keys(ARMOUR_OF) as (keyof typeof ARMOUR_OF)[]).flatMap((slot) =>
          of[slot] ? [] : [...ARMOUR_OF[slot]]
        ),
        ...(main && !isStrange ? [] : WEAPONS),
        ...(saysHands && !isStrange ? [] : OFFHANDS)
      ]
    })
  )
  const all = [...bases.values()]
  const own = onBody(worn).flatMap(({ slot }) => ownIn(worn, slot, bases)?.base ?? [])
  const kinds = [...goals.flatMap((of) => Object.values(of)), ...own]
  return {
    exact: new Set(goals.flatMap((of) => Object.values(of).map(({ name }) => name))),
    like: new Set(
      [...wanted, ...later].flatMap(({ goal, likeFrom }) =>
        likeFrom === null
          ? []
          : (likeFrom === 0 && goal.defence === null
              ? all.filter(({ itemClass }) => itemClass === goal.itemClass)
              : familyOf(bases, goal).filter((one) => one.level >= likeFrom)
            ).map(({ name }) => name)
      )
    ),
    used: new Set([
      ...kinds.flatMap((base) => familyOf(bases, base).map(({ name }) => name)),
      ...all.filter(({ itemClass }) => unsaid.has(itemClass)).map(({ name }) => name)
    ])
  }
}
