import {
  between,
  randomOf,
  type Random
} from '../../../../shared/poe2/trade/pretend-kinds.test-support'
import recorded from '../../../../shared/poe2/trade/real-prices/dagger-engulf.json'
import { NOW } from './goods-market.test-support'
import { RATES, siteRate, type Piece, type PretendAd } from './pretend-piece.test-support'
import { weaponLineId } from './trade-stat-texts.test-support'

/** The real dagger, and the ads that were really for sale beside it. */
export const DAGGER = { text: recorded.item, fair: recorded.paid.amount * RATES.divine } as const

const DAY = 86_400_000
const ENGULF = 'stat_4097332380'
const LEVELS = 'stat_3035140377'
const SPEED = 'stat_210067635'
const LINES: Readonly<Record<string, (value: number) => string>> = {
  [ENGULF]: () => 'Trigger Engulf In Darkness on Hit with Chaos Skills',
  [LEVELS]: (value) => `+${value} to Level of all Attack Skills`,
  [SPEED]: (value) => `${value}% increased Attack Speed`
}
type Asked = { readonly stats: readonly (readonly [string, number])[]; readonly dps: number }
const askedIn = (said: readonly string[]): Asked => ({
  stats: said.flatMap((one) => {
    const [, stat, least = '1'] = /(stat_\d+)(?: >= (\d+))?/.exec(one) ?? []
    return stat ? [[stat, Number(least)] as const] : []
  }),
  dps: Number(said.flatMap((one) => /^dps >= (\d+)/.exec(one)?.[1] ?? [])[0] ?? 0)
})

export const RECORDED = recorded.searches.map(({ asked, total, ads }) => ({
  ...askedIn(asked),
  total,
  prices: ads.map(({ amount, currency }) => amount * siteRate(currency))
}))

type Ad = (typeof recorded.searches)[number]['ads'][number]
const keyOf = (ad: Ad): string => [ad.amount, ad.currency, ad.base, ad.dps, ad.pdps].join(' ')

const dagger = (base: string, dps: number, pdps: number, mods: readonly string[]): Piece => ({
  category: 'weapon.dagger',
  base,
  rarity: 'Rare',
  itemLevel: 80,
  level: 77,
  sockets: 1,
  quality: 20,
  corrupted: false,
  lines: mods.flatMap((text) => {
    const stat = weaponLineId(text)
    // What the site has no number for is of no use to a search.
    return stat
      ? [{ stat: text.startsWith('Trigger') ? stat.replace('explicit', 'fractured') : stat, text }]
      : []
  }),
  numbers: { dps, pdps, edps: 0, aps: 2.1, crit: 15 }
})

function realAds(): readonly PretendAd[] {
  const seen = new Map<string, { ad: Ad; mods: string[] }>()
  recorded.searches.forEach(({ asked, ads }) => {
    const { stats } = askedIn(asked)
    ads.forEach((ad) => {
      const one = seen.get(keyOf(ad)) ?? { ad, mods: [...ad.mods] }
      const has = new Set(one.mods.map((mod) => weaponLineId(mod)))
      // The last lines of some ads were not kept, but the search that brought them says what they had.
      stats
        .filter(([stat]) => !has.has(`explicit.${stat}`))
        .forEach(([stat, least]) => one.mods.push(LINES[stat](least)))
      seen.set(keyOf(ad), one)
    })
  })
  return [...seen.values()].map(({ ad, mods }, at) => ({
    piece: dagger(ad.base, ad.dps, ad.pdps, mods),
    amount: ad.amount,
    currency: ad.currency,
    instant: true,
    seller: `Pretend#r${at}`,
    listedAt: NOW - DAY,
    standsFor: 1
  }))
}

const FLAT_CHAOS = 'Adds 41 to 66 Chaos damage'
/** Seen too, by who asked only for those with flat chaos, in divine. */
const WITH_CHAOS = [6, 10, 20, 20, 20, 25, 29, 35]
const BASES = ['Storm Dagger', 'Honed Dagger', 'Plate Piercer', 'Ritual Dagger', 'Spectral Kris']
const OTHERS = [
  'Adds 12 to 21 Physical Damage',
  'Adds 40 to 66 Fire Damage',
  'Adds 4 to 120 Lightning Damage',
  '+180 to Accuracy Rating',
  'Gain 20 Mana per enemy killed',
  '+20 to Dexterity'
]

const fitting = (engulf: boolean, levels: boolean, speed: number, dps: number) =>
  RECORDED.filter(
    ({ stats, dps: least }) =>
      dps >= least &&
      stats.every(([stat, value]) =>
        stat === ENGULF ? engulf : stat === LEVELS ? levels : speed >= value
      )
  )

/** The rest of what the site counted. None is cheaper than what the searches really brought first. */
function filler(random: Random, kind: (typeof KINDS)[number]): PretendAd {
  const { engulf, levels } = kind
  const speed = kind.fast ? Math.round(between(random, 20, 28)) : Math.round(between(random, 8, 19))
  const dps = Math.round(between(random, kind.dps[0], kind.dps[1]))
  const usual = kind.worth * Math.exp(between(random, 0, 1.6))
  const last = Math.max(
    0,
    ...fitting(engulf, levels, speed, dps).map(({ prices }) => Math.max(...prices))
  )
  const price = Math.max(usual, last * between(random, 1.01, 1.4))
  const isDivine = price >= RATES.divine
  const amount = Math.ceil(price / (isDivine ? RATES.divine : RATES.chaos))
  return {
    piece: dagger(BASES[Math.floor(random() * BASES.length)], dps, Math.round(dps * 0.4), [
      ...(engulf ? [LINES[ENGULF](1)] : []),
      ...(levels ? [LINES[LEVELS](2)] : []),
      LINES[SPEED](speed),
      OTHERS[Math.floor(random() * OTHERS.length)],
      OTHERS[Math.floor(random() * OTHERS.length)]
    ]),
    amount,
    currency: isDivine ? 'divine' : 'chaos',
    instant: true,
    seller: `Pretend#f${Math.floor(random() * 1e9)}`,
    listedAt: NOW - between(random, 0.1, 9) * DAY,
    standsFor: 1
  }
}

const { chaos, divine } = RATES
/** What each group of the recorded searches still lacks to get to its total, and what it goes for. */
const KINDS = [
  { engulf: true, levels: true, fast: true, dps: [400, 520], worth: 8 * divine, total: 701 },
  { engulf: true, levels: true, fast: true, dps: [380, 399], worth: 5 * divine, total: 85 },
  { engulf: true, levels: true, fast: false, dps: [300, 420], worth: 1 * divine, total: 2745 },
  { engulf: true, levels: false, fast: false, dps: [300, 450], worth: 14 * chaos, total: 5240 },
  { engulf: true, levels: false, fast: false, dps: [120, 299], worth: 20 * chaos, total: 4000 },
  { engulf: false, levels: true, fast: true, dps: [380, 480], worth: 4 * chaos, total: 4000 },
  { engulf: false, levels: true, fast: false, dps: [380, 480], worth: 3 * chaos, total: 9000 },
  { engulf: false, levels: true, fast: false, dps: [150, 379], worth: 3 * chaos, total: 9000 },
  { engulf: false, levels: false, fast: true, dps: [150, 480], worth: 1 * chaos, total: 9000 }
] as const

export function daggerMarket(): readonly PretendAd[] {
  const random = randomOf(6)
  const fillers = KINDS.flatMap((kind) => {
    const many = 60
    return Array.from({ length: many }, (_, at) => ({
      ...filler(random, kind),
      standsFor: Math.floor(kind.total / many) + Number(at < kind.total % many)
    }))
  })
  const chaosOnes = WITH_CHAOS.map((amount, at): PretendAd => ({
    piece: dagger(BASES[at % BASES.length], amount < 8 ? 392 : 405 + 4 * at, 190, [
      LINES[ENGULF](1),
      LINES[LEVELS](2),
      LINES[SPEED](23 + (at % 3)),
      FLAT_CHAOS
    ]),
    amount,
    currency: 'divine',
    instant: true,
    seller: `Pretend#c${at}`,
    listedAt: NOW - 2 * DAY,
    standsFor: 1
  }))
  return [...realAds(), ...chaosOnes, ...fillers]
}
