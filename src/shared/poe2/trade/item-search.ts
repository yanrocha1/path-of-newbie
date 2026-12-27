import type {
  Poe2Attribute,
  Poe2Element,
  Poe2ItemModValue,
  Poe2ItemModValues
} from '../engine/item-mod-values'
import type { TradeQuery, TradeStatFilter, TradeStatGroup } from './trade-link'
import { namesToAsk } from './trade-stats'

export type SearchGoal = 'damage' | 'toughness' | 'both'

export type ItemSearchOptions = {
  readonly goal: SearchGoal
  /** Most the person wants to pay, in Exalted Orbs; the site converts the other currencies. */
  readonly maxPrice?: number
}

const RESISTANCES: Record<Poe2Element, { pseudo: string; hash: string }> = {
  fire: { pseudo: 'pseudo.pseudo_total_fire_resistance', hash: 'stat_3372524247' },
  cold: { pseudo: 'pseudo.pseudo_total_cold_resistance', hash: 'stat_4220027924' },
  lightning: { pseudo: 'pseudo.pseudo_total_lightning_resistance', hash: 'stat_1671376347' },
  chaos: { pseudo: 'pseudo.pseudo_total_chaos_resistance', hash: 'stat_2923486259' }
}
const ALL_ELEMENTS_HASH = 'stat_2901986750'

const ATTRIBUTES: Record<Poe2Attribute, { pseudo: string; hash: string }> = {
  str: { pseudo: 'pseudo.pseudo_total_strength', hash: 'stat_4080418644' },
  dex: { pseudo: 'pseudo.pseudo_total_dexterity', hash: 'stat_3261801346' },
  int: { pseudo: 'pseudo.pseudo_total_intelligence', hash: 'stat_328541901' }
}
const SPIRIT_HASH = 'stat_3981240776'
/** PoB2 gives these no damage or toughness, yet nobody wants to lose them in a trade. */
const FELT_IN_PLAY: readonly string[] = [SPIRIT_HASH, 'stat_2250533757']

/** The site refuses searches that are too complex; this many ids still pass beside the other filters. */
const MOST_IDS = 30
const BEST_MODS = 8
const WORTH_ASKING = 0.005
/** A new piece must beat the worn one by this much, or bring this share of the best single mod. */
const BETTER_BY = 1.05
const FIRST_STEP = 0.5
/** Mods multiply each other, so the whole piece is worth a little more than their sum. */
const WHOLE_TO_SUM = 0.85
/** A worn mod worth this much damage is never given up for defence. */
const GREAT_DAMAGE = 0.05
const MOST_GREAT = 2

const OWN_DEFENCE = /^#%? (?:increased|to|to maximum) (?:Armour|Evasion|Energy Shield)/

const atLeastOf = (
  id: string,
  min: number
): TradeStatFilter & { readonly value: { readonly min: number } } => ({ id, value: { min } })
const hashOf = (mod: Poe2ItemModValue): string => mod.ids[0]?.split('.')[1] ?? ''

function worth(mod: Poe2ItemModValue, goal: SearchGoal): number {
  const damage = goal === 'toughness' ? 0 : Math.log1p(mod.damage ?? 0)
  const toughness = goal === 'damage' ? 0 : Math.log1p(mod.toughness ?? 0)
  return damage + toughness
}

/** The mods worth most to this build, leaving out what the search already asks for as a minimum. */
export function bestMods(values: Poe2ItemModValues, goal: SearchGoal): readonly Poe2ItemModValue[] {
  const { resistances, attributes } = values.keep
  const asked = new Set<string>(FELT_IN_PLAY)
  for (const [element, { hash }] of Object.entries(RESISTANCES)) {
    if (resistances[element as Poe2Element] > 0) {
      asked.add(hash)
      if (element !== 'chaos') {
        asked.add(ALL_ELEMENTS_HASH)
      }
    }
  }
  for (const [attribute, { hash }] of Object.entries(ATTRIBUTES)) {
    if (attributes[attribute as Poe2Attribute] > 0) {
      asked.add(hash)
    }
  }
  return values.mods
    .filter(
      (mod) =>
        mod.value !== 0 &&
        worth(mod, goal) >= WORTH_ASKING &&
        !asked.has(hashOf(mod)) &&
        !(values.category.startsWith('armour.') && OWN_DEFENCE.test(mod.text))
    )
    .toSorted((a, b) => worth(b, goal) - worth(a, goal))
    .slice(0, BEST_MODS)
}

function leastProperties(values: Poe2ItemModValues): Record<string, { min: number }> {
  const { armour, evasion, energyShield, spirit, damagePerSecond, runes } = values.properties
  const isWeapon = values.category.startsWith('weapon.')
  const hitsWithWeapon = values.mods.some(
    (mod) => mod.text.startsWith('Adds # to # ') && (mod.damage ?? 0) >= WORTH_ASKING
  )
  const named = {
    ar: armour,
    ev: evasion,
    es: energyShield,
    spirit,
    dps: isWeapon && hitsWithWeapon ? damagePerSecond : null,
    rune_sockets: runes
  }
  return Object.fromEntries(
    Object.entries(named).flatMap(([name, least]) =>
      least && least >= 1 ? [[name, { min: Math.floor(least) }]] : []
    )
  )
}

/** Adds up what the piece's mods are worth and asks for more than the worn piece has. Asking for each
 *  mod by itself would refuse a better piece for lacking one of them. */
function beatsWorn(
  values: Poe2ItemModValues,
  goal: SearchGoal,
  roomForIds: number
): TradeStatGroup[] {
  let ids = 0
  const fitting = bestMods(values, goal).filter(
    (mod) => (ids += namesToAsk(mod.ids).length) <= roomForIds
  )
  const weighed = fitting.map((mod) => ({
    mod,
    weight: Math.round((1e6 * worth(mod, goal)) / mod.value) / 1000
  }))
  const [first] = weighed
  if (!first) {
    return []
  }
  // A mod a common piece never has would set a least that few pieces reach.
  const common = weighed.find(({ mod }) => !mod.onlyFromBreach) ?? first
  const sumOfWorn = weighed.reduce((sum, { mod, weight }) => sum + weight * (mod.worn ?? 0), 0)
  const least = Math.max(
    (sumOfWorn + (goal === 'toughness' ? 0 : 1000 * unexplainedDamage(values))) * BETTER_BY,
    common.weight * common.mod.value * FIRST_STEP
  )
  return [
    {
      type: 'weight',
      value: { min: Math.ceil(least) },
      filters: weighed.flatMap(({ mod, weight }) =>
        namesToAsk(mod.ids).map((id) => ({ id, value: { weight } }))
      )
    }
  ]
}

/** Damage the worn piece brings that none of its mods accounts for, as a unique's own effect. */
function unexplainedDamage(values: Poe2ItemModValues): number {
  const explained = values.mods.reduce(
    (sum, mod) => sum + (worth(mod, 'damage') * (mod.worn ?? 0)) / (mod.value || 1),
    0
  )
  return Math.max(0, Math.log1p(values.wornGain.damage ?? 0) * WHOLE_TO_SUM - explained)
}

/** What the person has today and the sum alone could trade away. */
function kept(values: Poe2ItemModValues, goal: SearchGoal): TradeStatGroup[] {
  const felt = values.mods.flatMap((mod) => {
    const missing = hashOf(mod) === SPIRIT_HASH ? values.keep.spirit : 0
    const least = Math.max(mod.worn ?? 0, missing)
    return FELT_IN_PLAY.includes(hashOf(mod)) && least > 0 ? [{ mod, least }] : []
  })
  const great =
    goal === 'damage'
      ? []
      : values.mods
          .filter(
            (mod) =>
              mod.worn &&
              worth(mod, 'damage') >= GREAT_DAMAGE &&
              !FELT_IN_PLAY.includes(hashOf(mod))
          )
          .toSorted((a, b) => worth(b, 'damage') - worth(a, 'damage'))
          .slice(0, MOST_GREAT)
          .map((mod) => ({ mod, least: mod.worn ?? 0 }))
  // An attack weapon already answers for its damage as a whole.
  const lasting = leastProperties(values).dps ? felt : [...felt, ...great]
  return lasting.map(({ mod, least }) => ({
    type: 'count',
    value: { min: 1 },
    filters: namesToAsk(mod.ids).map((id) => atLeastOf(id, least))
  }))
}

/** A search for a piece that loses nothing the build needs and is worth more to it than the worn one. */
export function itemSearch(values: Poe2ItemModValues, options: ItemSearchOptions): TradeQuery {
  // Defence must not pay for a unique's own damage: then only damage counts in the sum.
  const goal =
    options.goal === 'both' && unexplainedDamage(values) >= GREAT_DAMAGE ? 'damage' : options.goal
  const { resistances, attributes } = values.keep
  const needed = [
    ...Object.entries(RESISTANCES).map(([element, { pseudo }]) =>
      atLeastOf(pseudo, resistances[element as Poe2Element])
    ),
    ...Object.entries(ATTRIBUTES).map(([attribute, { pseudo }]) =>
      atLeastOf(pseudo, attributes[attribute as Poe2Attribute])
    )
  ].filter(({ value }) => value.min > 0)
  const properties = leastProperties(values)
  const minimums: TradeStatGroup[] = [
    ...(needed.length > 0 ? [{ type: 'and' as const, filters: needed }] : []),
    ...kept(values, goal)
  ]
  const asked = minimums.reduce((sum, group) => sum + group.filters.length, 0)

  return {
    status: { option: 'securable' },
    ...(values.grantingBase && values.grantedDamage >= GREAT_DAMAGE
      ? { type: values.grantingBase }
      : {}),
    stats: [...minimums, ...beatsWorn(values, goal, MOST_IDS - asked)],
    filters: {
      type_filters: {
        filters: { category: { option: values.category }, rarity: { option: 'nonunique' } }
      },
      req_filters: { filters: { lvl: { max: values.level } } },
      ...(Object.keys(properties).length > 0 ? { equipment_filters: { filters: properties } } : {}),
      ...(options.maxPrice
        ? { trade_filters: { filters: { price: { max: options.maxPrice } } } }
        : {})
    }
  }
}
