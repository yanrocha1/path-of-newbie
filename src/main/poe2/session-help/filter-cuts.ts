import type { FilterStep, Keepable } from '../../../shared/poe2/session-help/filter-steps'
import { familyOf, type BaseList, type ItemBase } from './base-list'
import { SMALL_CURRENCY, sureBlock, sureHide, type SureClass } from './filter-rules'
import { TIERED, type Sought } from './sought-bases'
import { levelOfFile, newestAt } from './wanted-pieces'

const JEWELLERY: readonly SureClass[] = ['Amulets', 'Belts', 'Rings']
const FLASKS: readonly SureClass[] = ['Life Flasks', 'Mana Flasks']

export type Cleaning = {
  readonly step: FilterStep
  readonly level: number
  readonly sought: Sought
  /** What the person said never to hide. */
  readonly keep: readonly Keepable[]
}

/** A plain piece of this level of item can have the best the game gives. */
const WORTH_MAKING = 80
/** And only on a base this near the best of its kind. */
const NEAR_THE_BEST = 5
/** Wands, staves, sceptres, quivers and the odd kinds have neither damage nor defences: one of them that
 *  asks for a low level is another thing, and not a weaker one. */
const isBest = ({ level, worth }: ItemBase, best: number): boolean =>
  worth === null || level >= best - NEAR_THE_BEST

type Looked = {
  readonly base: ItemBase
  readonly isUsed: boolean
  /** The person left it behind, of a kind they use. */
  readonly isOld: boolean
  readonly isBest: boolean
}
type Cut = {
  readonly step: FilterStep
  /** Only from these areas on: somebody new, still with this file, sees everything. */
  readonly area: number
  readonly rarity: 'Normal' | 'Magic' | 'Rare'
  readonly classes: readonly SureClass[]
  readonly takes: (one: Looked) => boolean
}

const notForThem = ({ isUsed, isOld }: Looked): boolean => !isUsed || isOld
const unusedBelow =
  (level: number) =>
  ({ isUsed, isBest, base }: Looked): boolean =>
    !isUsed && !isBest && base.level < level

/** Each step has all of those before it, so it never shows again what one of them hid. */
const CUTS: readonly Cut[] = [
  { step: 1, area: 28, rarity: 'Normal', classes: TIERED, takes: notForThem },
  { step: 2, area: 45, rarity: 'Magic', classes: TIERED, takes: notForThem },
  { step: 2, area: 45, rarity: 'Normal', classes: FLASKS, takes: ({ isOld }) => isOld },
  { step: 2, area: 45, rarity: 'Magic', classes: FLASKS, takes: ({ isOld }) => isOld },
  { step: 3, area: 65, rarity: 'Rare', classes: TIERED, takes: unusedBelow(50) },
  { step: 4, area: 65, rarity: 'Rare', classes: TIERED, takes: unusedBelow(65) },
  { step: 4, area: 65, rarity: 'Normal', classes: TIERED, takes: () => true },
  { step: 4, area: 65, rarity: 'Normal', classes: JEWELLERY, takes: () => true },
  { step: 4, area: 65, rarity: 'Magic', classes: JEWELLERY, takes: () => true },
  { step: 5, area: 75, rarity: 'Rare', classes: TIERED, takes: unusedBelow(100) }
]
const CURRENCY_STEP: FilterStep = 5

const named = (all: readonly string[]): string =>
  [...new Set(all)]
    .toSorted()
    .map((name) => `"${name}"`)
    .join(' ')

/** Two flasks back still help who has not found the last ones. */
function oldFlaskBelow(all: readonly ItemBase[], itemClass: SureClass, level: number): number {
  const usable = all
    .filter((one) => one.itemClass === itemClass && one.level <= level)
    .map((one) => one.level)
    .toSorted((a, b) => b - a)
  return usable[1] ?? 0
}

function lookedAt(
  bases: BaseList,
  { sought, level: exactLevel }: Cleaning
): (base: ItemBase) => Looked {
  const level = levelOfFile(exactLevel)
  const all = [...bases.values()]
  const known = new Map<string, { best: number; from: number }>()
  return (base) => {
    const { armour, evasion, es } = base.defence ?? {}
    const key = [base.itemClass, base.defence !== null, armour, evasion, es].join()
    let kind = known.get(key)
    if (!kind) {
      const family = familyOf(bases, base)
      kind = {
        best: Math.max(...family.map((one) => one.level)),
        from: FLASKS.includes(base.itemClass)
          ? oldFlaskBelow(all, base.itemClass, level)
          : newestAt(family, level)
      }
      known.set(key, kind)
    }
    return {
      base,
      isUsed: sought.used.has(base.name),
      isOld: base.level < kind.from && (base.worth !== null || FLASKS.includes(base.itemClass)),
      isBest: isBest(base, kind.best)
    }
  }
}

const QUIET_LOOK = ['SetFontSize 36']
const RARE_LOOK = [
  'SetFontSize 42',
  'SetBorderColor 214 116 60 255',
  'MinimapIcon 1 Orange Diamond'
]
const NEXT_LOOK = ['SetFontSize 38', 'SetBorderColor 170 104 66 255']

/** What a block that hides gear leaves to the person's own filter: the better ones of the kind. Said in
 *  the block itself and not by a block that shows them, which would take away the look and the sound the
 *  person's filter gives them, or show what it hides. */
export const LEFT_ALONE = ['Quality <= 0', 'Sockets <= 1'] as const
/** Of plain ones that are worth making into something. */
export const NOT_WORTH_MAKING = `ItemLevel <= ${WORTH_MAKING - 1}`
/** The best the game drops with its mods still hidden. */
export const NOT_OF_THE_BEST = 'UnidentifiedItemTier <= 4'

/** What the person said never to hide. It counts at every step, also the first. */
export function keptBlocks(keep: readonly Keepable[], bases: BaseList): string[] {
  // Nothing under the app's own cuts hides currency because of the app: see `filter-family.ts`.
  const classes = keep.filter((one) => one !== 'Stackable Currency')
  return classes.length === 0
    ? []
    : [
        sureBlock([`Class == ${named(classes)}`, 'Rarity Normal Magic Rare'], QUIET_LOOK, (name) =>
          bases.has(name)
        )
      ].filter((block) => block !== null)
}

/** First what no step hides, in the words of the game, and only then what this one does. Uniques, gems,
 *  jewels, runes, waystones and whatever else is not gear no block here speaks of. */
export function cleaningBlocks(
  cleaning: Cleaning,
  bases: BaseList,
  /** Whether the person's own filter shows this one for what it is. */
  isNamed: (name: string, rarity: string) => boolean = () => false
): string[] {
  const { step, sought, keep } = cleaning
  if (step === 0) {
    return []
  }
  const knows = (name: string): boolean => bases.has(name)
  const look = lookedAt(bases, cleaning)
  const all = [...bases.values()].map(look)
  const gear = `Class == ${named([...TIERED, ...JEWELLERY, ...FLASKS])}`
  const ofKind = (classes: readonly SureClass[], takes: Cut['takes']): string[] =>
    all
      .filter((one) => classes.includes(one.base.itemClass) && takes(one))
      .map(({ base }) => base.name)
  const shown: readonly (readonly [readonly string[], readonly string[]])[] = [
    [['Rarity Normal Magic Rare', `BaseType == ${named([...sought.exact])}`], NEXT_LOOK],
    [['Rarity Magic Rare', `BaseType == ${named([...sought.like])}`], NEXT_LOOK],
    [[gear, 'Rarity Normal Magic Rare', 'AlwaysShow True'], RARE_LOOK],
    [[gear, 'Rarity Normal Magic Rare', 'TwiceCorrupted True'], RARE_LOOK]
  ]
  const worthMaking = new Set([
    ...ofKind(TIERED, (one) => one.isBest),
    ...ofKind(JEWELLERY, () => true)
  ])
  const hidden = CUTS.filter((cut) => cut.step <= step).flatMap(
    ({ area, rarity, classes, takes }) =>
      classes.flatMap((itemClass) => {
        const names = keep.includes(itemClass)
          ? []
          : ofKind([itemClass], takes).filter(
              (name) =>
                !sought.exact.has(name) &&
                !(rarity !== 'Normal' && sought.like.has(name)) &&
                !isNamed(name, rarity)
            )
        const hide = (some: readonly string[], ...more: readonly string[]): (string | null)[] =>
          some.length === 0
            ? []
            : [
                sureHide(
                  [
                    `Class == "${itemClass}"`,
                    `Rarity ${rarity}`,
                    `AreaLevel >= ${area}`,
                    ...LEFT_ALONE,
                    ...more,
                    `BaseType == ${named(some)}`
                  ],
                  knows
                )
              ]
        return rarity === 'Normal'
          ? [
              ...hide(names.filter((name) => !worthMaking.has(name))),
              ...hide(
                names.filter((name) => worthMaking.has(name)),
                NOT_WORTH_MAKING
              )
            ]
          : hide(names, NOT_OF_THE_BEST)
      })
  )
  const currency =
    step >= CURRENCY_STEP && !keep.includes('Stackable Currency')
      ? [
          sureHide(
            [
              'Class == "Stackable Currency"',
              'AreaLevel >= 75',
              `BaseType == ${named(SMALL_CURRENCY)}`
            ],
            knows
          )
        ]
      : []
  return [
    ...shown.map(([conditions, how]) => sureBlock(conditions, how, knows)),
    ...hidden,
    ...currency
  ].filter((block) => block !== null)
}
