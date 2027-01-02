import {
  END_RESISTANCE_PENALTY,
  rewardsLeft,
  rewardsMayCover,
  type RewardedStat,
  type UncountedRewards
} from '../build/campaign-rewards'
import type { Poe2CheckUp, Poe2CheckUpFinding } from '../engine/check-up'
import { whatToTurnOff } from '../live/look-ahead'
import { isOwnSlot, type OwnSlot } from '../live/own-pieces'
import type { TradeQuery, TradeStatFilter } from '../trade/trade-link'
import type { BrokenStep, ImproveAbout, ImproveBuy, ShortResistance } from './index'

const CATEGORIES: Readonly<Record<string, string>> = {
  Helmet: 'armour.helmet',
  'Body Armour': 'armour.chest',
  Gloves: 'armour.gloves',
  Boots: 'armour.boots',
  Belt: 'accessory.belt',
  Amulet: 'accessory.amulet',
  'Ring 1': 'accessory.ring',
  'Ring 2': 'accessory.ring',
  'Ring 3': 'accessory.ring',
  'Flask 1': 'flask.life',
  'Flask 2': 'flask.mana'
}
/** Of the main weapon, what goes in the other hand. */
const OTHER_HAND: Readonly<Record<string, string>> = {
  'weapon.bow': 'armour.quiver',
  'weapon.wand': 'armour.focus',
  'weapon.sceptre': 'armour.focus'
}
const RESISTS = {
  fire: 'pseudo.pseudo_total_fire_resistance',
  cold: 'pseudo.pseudo_total_cold_resistance',
  lightning: 'pseudo.pseudo_total_lightning_resistance'
} as const
const ATTRIBUTES = {
  str: 'pseudo.pseudo_total_strength',
  dex: 'pseudo.pseudo_total_dexterity',
  int: 'pseudo.pseudo_total_intelligence'
} as const
const SPIRIT = 'explicit.stat_3981240776'
/** A piece with one of these is worth looking at; any more would leave out most of them. */
const SOME_RESISTANCE = 10

/** A piece for an empty place: whatever it brings is more than nothing, and nothing is lost. */
export function searchForEmpty(
  slot: string,
  known: {
    readonly level: number
    readonly low: readonly ShortResistance[]
    /** The trade site's name for the weapon in the main hand. */
    readonly mainHand: string | null
    /** What it is looked for, besides filling the place. */
    readonly need?: TradeStatFilter
  }
): TradeQuery {
  const { level, low, mainHand, need } = known
  const category = slot.startsWith('Weapon 2')
    ? (OTHER_HAND[mainHand ?? ''] ?? 'armour.shield')
    : slot.startsWith('Weapon')
      ? 'weapon'
      : (CATEGORIES[slot] ?? 'accessory')
  const wanted = category.startsWith('flask') || category === 'weapon' ? [] : low
  return {
    status: { option: 'securable' },
    stats: need
      ? [{ type: 'and', filters: [need] }]
      : wanted.length > 0
        ? [
            {
              type: 'count',
              value: { min: 1 },
              filters: wanted.map(({ element }) => ({
                id: RESISTS[element],
                value: { min: SOME_RESISTANCE }
              }))
            }
          ]
        : [],
    filters: {
      type_filters: {
        filters: { category: { option: category }, rarity: { option: 'nonunique' } }
      },
      req_filters: { filters: { lvl: { max: level } } }
    }
  }
}

/** The one every player wears first, and another once it is there. By its base: the site has no sure
 *  name for the kind. */
const charmSearch = (thaws: boolean, level: number): TradeQuery => ({
  status: { option: 'securable' },
  type: thaws ? 'Stone Charm' : 'Thawing Charm',
  stats: [],
  filters: {
    type_filters: { filters: { rarity: { option: 'nonunique' } } },
    req_filters: { filters: { lvl: { max: level } } }
  }
})

const atLeast = (id: string, short: number): TradeStatFilter => ({
  id,
  value: { min: Math.ceil(short) }
})
/** So that who still wears little also hears of what is free. */
const MOST_PLACES = 2
const empty = (slot: string, search: TradeQuery): ImproveBuy => ({ slot, wishes: [], search })
/** Where most people find what they are short of, until the engine says where it costs nothing. */
const USUAL_PLACE = { resistance: 'Ring 1', attribute: 'Ring 1', spirit: 'Amulet' } as const

export type BrokenSituation = {
  readonly level: number
  /** Of which numbers the file marks no reward of the campaign, or what is left to know of a person. */
  readonly uncounted: UncountedRewards
  readonly mainHand: string | null
  /** The app only knows the pieces somebody copied, or that the file has: an empty place may not be. */
  readonly unseen: boolean
  /** Places the person said to be empty: those are. */
  readonly bare: readonly OwnSlot[]
}

/** What does not work and what kills, the most urgent first, with what is only suspected apart: a
 *  reward of the campaign the file leaves out may be all that is missing. */
export function brokenSteps(
  { facts, findings }: Poe2CheckUp,
  { level, uncounted, mainHand, unseen, bare }: BrokenSituation
): { readonly steps: readonly BrokenStep[] } & Pick<ImproveAbout, 'unsure' | 'lacks'> {
  const unsure = new Set<ImproveAbout['unsure'][number]>()
  const low: ShortResistance[] = []
  // Of a person the app knows which bonuses are in doubt, and the engine only whether there is any.
  const isUnsure = (basis: Poe2CheckUpFinding['basis']): boolean =>
    basis === 'unsure' && !(typeof uncounted === 'object' && 'left' in uncounted)
  const maybeOf = (stat: RewardedStat): { maybe?: number } => {
    const maybe = rewardsLeft(uncounted, stat)
    return maybe > 0 ? { maybe } : {}
  }
  // As in the check-up of the build: what the game takes at the end of the campaign is no hole of today.
  const isOfTheEnd = facts.campaign && facts.resistancePenalty === END_RESISTANCE_PENALTY
  for (const one of findings) {
    if (one.kind !== 'resistance' || one.element === 'chaos' || one.basis === 'advice') {
      continue
    }
    const { element, now, cap } = one
    const enough = facts.campaign ? 0 : cap
    if (isOfTheEnd || isUnsure(one.basis) || rewardsMayCover(uncounted, element, enough - now)) {
      unsure.add('resistance')
    } else {
      low.push({ element, now, cap, enough, ...maybeOf(element) })
    }
  }
  low.sort((a, b) => a.now - a.enough - (b.now - b.enough))
  const usual = (kind: keyof typeof USUAL_PLACE, need?: TradeStatFilter): ImproveBuy => {
    const slot = USUAL_PLACE[kind]
    // Any of them fills an empty place, but a step for the lowest one looks for that one.
    return empty(
      slot,
      searchForEmpty(slot, { level, low: low.slice(0, 1), mainHand, ...(need && { need }) })
    )
  }
  const stepOf = (one: Poe2CheckUpFinding): BrokenStep | null => {
    switch (one.kind) {
      case 'attribute': {
        const { attribute, now, need, by } = one
        if (rewardsMayCover(uncounted, attribute, need - now)) {
          unsure.add('attribute')
          return null
        }
        return {
          kind: 'attribute',
          attribute,
          now,
          need,
          ...(by && { by }),
          ...maybeOf(attribute),
          buy: usual(
            'attribute',
            atLeast(ATTRIBUTES[attribute], need - now - (maybeOf(attribute).maybe ?? 0))
          )
        }
      }
      case 'spirit': {
        if (isUnsure(one.basis) || rewardsMayCover(uncounted, 'spirit', one.short)) {
          unsure.add('spirit')
          return null
        }
        const { maybe = 0 } = maybeOf('spirit')
        const all = facts.spirit
        const off = all ? whatToTurnOff(all.skills, one.short - maybe) : (one.fit?.off ?? [])
        return {
          kind: 'spirit',
          short: Math.ceil(one.short),
          off: off.map(({ name }) => name),
          ...maybeOf('spirit'),
          buy: usual('spirit', atLeast(SPIRIT, one.short - maybe))
        }
      }
      case 'empty-slot': {
        const { slot } = one
        const [, socket] = /^Jewel (\d+)$/.exec(slot) ?? []
        if (socket !== undefined) {
          // A jewel nobody showed is never one to buy: the board asks for it instead.
          return unseen ? null : { kind: 'socket', point: Number(socket), count: 1 }
        }
        return unseen && isOwnSlot(slot) && !bare.includes(slot)
          ? { kind: 'copy', slots: [slot] }
          : {
              kind: 'empty',
              slot,
              ...(isOwnSlot(slot) && bare.includes(slot) && { said: true as const }),
              buy: empty(slot, searchForEmpty(slot, { level, low, mainHand }))
            }
      }
      case 'empty-charms':
        return unseen && !bare.some((slot) => slot.startsWith('Charm'))
          ? null
          : {
              kind: 'charm',
              count: one.count,
              buy: empty('Charm 1', charmSearch(facts.thaws, level))
            }
      default:
        return null
    }
  }
  const steps = findings.flatMap((one) => (one.basis === 'advice' ? [] : (stepOf(one) ?? [])))
  const order: readonly BrokenStep['kind'][] = ['attribute', 'spirit']
  const isBroken = ({ kind }: BrokenStep): boolean => order.includes(kind)
  const sockets = steps.flatMap((one) => (one.kind === 'socket' ? [one] : []))
  const toCopy = steps.flatMap((one) => (one.kind === 'copy' ? one.slots : []))
  const places = [
    ...(toCopy.length > 0 ? [{ kind: 'copy' as const, slots: toCopy }] : []),
    ...steps.filter((one) => !isBroken(one) && one.kind !== 'copy' && one.kind !== 'socket'),
    // As many as there are, it is one thing to do.
    ...sockets.slice(0, 1).map((one) => ({ ...one, count: sockets.length }))
  ].slice(0, MOST_PLACES)
  return {
    steps: [
      ...steps.filter(isBroken),
      ...(low.length > 0
        ? [
            {
              kind: 'resistance' as const,
              low,
              buy: usual('resistance')
            }
          ]
        : []),
      ...places
    ],
    unsure: [...unsure],
    lacks: findings.some(
      (one) =>
        one.basis === 'broken' ||
        (one.basis === 'missing' &&
          !(isOfTheEnd && one.kind === 'resistance' && one.element !== 'chaos'))
    )
  }
}
