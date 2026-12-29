import {
  between,
  randomOf,
  type Random
} from '../../../../shared/poe2/trade/pretend-kinds.test-support'
import { NOW } from '../price-proof/goods-market.test-support'
import {
  RATES,
  type Piece as SitePiece,
  type PretendAd
} from '../price-proof/pretend-piece.test-support'
import { STAT_LIST } from '../price-proof/trade-stat-texts.test-support'
import { drawPiece, GOALS, pick, round } from './draw-pieces.test-support'
import { drawnFrom, isWeak } from './fair-price.test-support'
import { shapeOf } from './game-data.test-support'
import { familiesFor, kindOf, rolled, type Piece } from './kinds.test-support'
import { byWorth, tierMoved, without } from './moved-pieces.test-support'
import { BODY, MOLDS, type Mold } from './real-mold.test-support'
import {
  levelOf,
  priceOf,
  runeText,
  shownOf,
  uniquesOf,
  topsOf,
  usualSockets
} from './pieces.test-support'

const BY_SHAPE = Map.groupBy(
  STAT_LIST,
  ([id, text]) => `${id.split('.')[0]} ${shapeOf(text.replace(/ \([\w ]+\)$/, ''))}`
)
const statOf = (kind: string, text: string): string | undefined =>
  BY_SHAPE.get(`${kind} ${shapeOf(text)}`)?.[0]?.[0]

/** The piece as the site keeps it. It counts damage and defences as if of full quality. */
export function onSite(piece: Piece): SitePiece {
  const { kind, base, affixes, corruption, rune, unique, header } = piece
  const own = (made: string, text: string) => {
    // Some the site has only the other way around: "increased" for what came as "reduced".
    const stat =
      statOf(made, text) ?? statOf(made, text.replace('reduced', 'increased')) ?? `${made}.stat_0`
    return [{ stat, text }]
  }
  const { totals } = shownOf(piece, 20)
  const { uses, tier: _tier, ...ofMap } = header
  return {
    category: kindOf(piece).category,
    base: base.name,
    ...(unique && { name: unique.name }),
    rarity: piece.rarity,
    itemLevel: piece.itemLevel,
    level: levelOf(piece),
    sockets: piece.sockets,
    quality: piece.quality,
    corrupted: piece.isCorrupted,
    ...(piece.isSanctified && { sanctified: true }),
    lines: [
      ...affixes.flatMap(({ mod, at, made }) =>
        mod.lines.map(({ text, stat }) => ({
          stat: `${kind === 'relic' ? 'sanctum' : made}.${stat}`,
          text: rolled(text, at)
        }))
      ),
      ...(corruption ? corruption.mod.lines : []).map(({ text, stat }) => ({
        stat: `enchant.${stat}`,
        text: rolled(text, corruption!.at)
      })),
      ...(rune ? own('rune', runeText(piece)) : []),
      ...base.implicits.flatMap((text) =>
        kind === 'tablet'
          ? STAT_LIST.filter(([id, said]) => id.startsWith('implicit.') && said.startsWith(text))
              .slice(0, 1)
              .map(([stat]) => ({ stat, text: `${text}\n${uses} uses remaining` }))
          : own('implicit', rolled(text, piece.implicitAt))
      )
    ],
    numbers: { ...totals, ...ofMap }
  }
}

const inCoins = (
  price: number,
  isExact: boolean
): { readonly amount: number; readonly currency: string } => {
  const currency =
    price >= RATES.divine ? 'divine' : price >= 1.3 * RATES.chaos ? 'chaos' : 'exalted'
  const amount = price / RATES[currency]
  // People ask whole numbers, and halves while it is little.
  return {
    currency,
    amount: isExact
      ? amount
      : Math.max(1, amount < 10 ? Math.round(amount * 2) / 2 : Math.round(amount))
  }
}
const DAY = 86_400_000

let sellers = 0
function ad(
  piece: Piece,
  price: number,
  isExact: boolean,
  random: Random,
  standsFor = 1
): PretendAd {
  sellers += 1
  return {
    piece: onSite(piece),
    ...inCoins(price, isExact),
    instant: isExact || random() < 0.75,
    seller: `Pretend#${sellers}`,
    listedAt: NOW - DAY * between(random, 0.05, isExact ? 1 : 5),
    standsFor
  }
}

const floods = new Map<string, readonly { readonly piece: Piece; readonly price: number }[]>()
/** What is for sale of the kind, whatever the item: most of it is worth little. */
function floodOf(kind: string): readonly { readonly piece: Piece; readonly price: number }[] {
  const known = floods.get(kind)
  if (known) {
    return known
  }
  const random = randomOf(Math.floor(drawnFrom(`flood ${kind}`) * 2 ** 31))
  const goals = GOALS.filter(
    (goal) => goal !== 'unidentified' && (goal !== 'unique' || uniquesOf(kind).length > 0)
  )
  const drawn = Array.from({ length: 220 }, () => {
    const piece = drawPiece(kind, pick(random, goals), random)
    return { piece, price: priceOf(piece) }
  })
  floods.set(kind, drawn)
  return drawn
}

const jittered = (piece: Piece, random: Random): Piece => ({
  ...piece,
  affixes: piece.affixes.map((one) => ({
    ...one,
    at: Math.min(1, Math.max(0, round(one.at + between(random, -0.2, 0.2))))
  }))
})
const isWeakAt = (piece: Piece, at: number): boolean =>
  piece.affixes[at].mod.lines.every(({ text }) =>
    isWeak(shapeOf(text), piece.kind, topsOf(piece.kind))
  )
/** What makes the price, when the piece also has two lines or more that nobody pays for beside it. */
function strongBesideWeak(piece: Piece): ReadonlySet<number> | null {
  const strong = piece.affixes.flatMap((_, at) => (isWeakAt(piece, at) ? [] : [at]))
  const isBeside = !piece.unique && strong.length > 0 && strong.length <= piece.affixes.length - 2
  return isBeside ? new Set(strong) : null
}
const hasAllOf = (one: Piece, piece: Piece): boolean =>
  one.isSanctified === piece.isSanctified &&
  one.sockets >= piece.sockets &&
  piece.affixes.every(({ mod }) => one.affixes.some((other) => other.mod.group === mod.group))
/** Keeps what makes the price and draws the rest again. */
function kin(piece: Piece, kept: ReadonlySet<number>, random: Random): Piece {
  const from = drawPiece(piece.kind, 'mixed', random)
  const own = piece.affixes.filter((_, at) => kept.has(at))
  const others = from.affixes.filter(
    ({ mod }) =>
      !own.some((one) => one.mod.group === mod.group) &&
      [...familiesFor(piece).values()].some((mods) => mods.includes(mod))
  )
  const room =
    piece.rarity === 'Magic' || piece.kind === 'jewel' || piece.kind === 'tablet'
      ? piece.rarity === 'Magic'
        ? 1
        : 2
      : 3
  const affixes = [...own]
  others.forEach((one) => {
    if (
      affixes.length < piece.affixes.length &&
      affixes.filter(({ mod }) => mod.type === one.mod.type).length < room
    ) {
      affixes.push(one)
    }
  })
  return { ...piece, affixes }
}

/** The better the piece, the fewer the others like it. */
const twinsOf = (price: number): number =>
  price > 50 * RATES.divine ? 2 : price > 5 * RATES.divine ? 4 : price > RATES.divine ? 6 : 9

function around(piece: Piece, random: Random): readonly Piece[] {
  if (piece.affixes.length === 0) {
    return Array.from({ length: 12 }, () => ({
      ...piece,
      itemLevel: Math.round(between(random, 70, 84))
    }))
  }
  const order = byWorth(piece)
  const twins = Array.from({ length: twinsOf(priceOf(piece)) }, () => jittered(piece, random))
  if (piece.unique) {
    return [
      ...twins,
      ...Array.from({ length: 8 }, () => ({
        ...piece,
        affixes: piece.affixes.map((one) => ({ ...one, at: round(random()) }))
      }))
    ]
  }
  const kins = [1, 2, 3].flatMap((many) =>
    Array.from({ length: 4 }, () =>
      kin(piece, new Set(order.slice(0, Math.max(1, piece.affixes.length - many))), random)
    )
  )
  const moved = order.flatMap((at) =>
    [-1, 1, 2].flatMap((by) => {
      const one = tierMoved(piece, at, by)
      return one ? [jittered(one, random)] : []
    })
  )
  const dropped = order
    .slice(0, 4)
    .flatMap((at) => [
      without(piece, at),
      kin(piece, new Set(order.filter((one) => one !== at)), random),
      kin(piece, new Set([at]), random)
    ])
  return [...twins, ...kins, ...moved, ...dropped]
}

/** A sanctified piece or one with a socket more is as the body armour; of the others, any of the four. */
const moldFor = (piece: Piece, seed: string): Mold =>
  piece.isSanctified || piece.sockets > usualSockets(piece.kind)
    ? BODY
    : MOLDS[Math.floor(drawnFrom(`${seed} mold`) * MOLDS.length)]
/** Most of those for sale have what makes the price, and not the rest of this one. Only the ten cheapest
 *  of each real piece were seen: the others ask more than them. */
function crowdOf(
  piece: Piece,
  strong: ReadonlySet<number>,
  mold: Mold,
  random: Random
): readonly { readonly piece: Piece; readonly times: number }[] {
  return Array.from({ length: 60 }, (_, at) => ({
    piece: {
      ...jittered(kin(piece, strong, random), random),
      isSanctified: random() < mold.sanctified,
      sockets: random() < 0.7 ? Math.min(piece.sockets, usualSockets(piece.kind)) : piece.sockets
    },
    times: mold.crowd[at] ?? mold.crowd.at(-1)! * between(random, 1, 2.5)
  }))
}

/** Everybody asks what the rule says. With `isNoisy` they also ask a little more or less, a few set a trap,
 *  a few ads are old and a few ask in a coin nobody uses. Without it, nothing but the app can turn a better
 *  piece into a cheaper one. */
export function marketFor(piece: Piece, seed: string, isNoisy: boolean): readonly PretendAd[] {
  const random = randomOf(Math.floor(drawnFrom(seed) * 2 ** 31))
  // What the game hides cannot be in an ad of the same.
  const own = { ...piece, isUnidentified: false }
  const ask = (price: number): number => (isNoisy ? price * between(random, 0.85, 1.25) : price)
  const strong = strongBesideWeak(own)
  const mold = moldFor(own, seed)
  const near = around(own, random).map((one) => {
    const isDream = isNoisy && strong && mold.dreams.length > 0 && hasAllOf(one, own)
    const dream = isDream ? pick(random, mold.dreams) : 1
    return ad(one, ask(priceOf(one)) * dream, !isNoisy, random)
  })
  const flood = floodOf(piece.kind).map(({ piece: one, price }) =>
    ad(one, ask(price), !isNoisy, random, price < RATES.chaos ? 20 : price < RATES.divine ? 4 : 1)
  )
  const crowd = strong
    ? crowdOf(own, strong, mold, random)
        .filter(({ piece: one }) => !hasAllOf(one, own))
        .map(({ piece: one, times }) =>
          ad(one, priceOf(one) * (isNoisy ? times : 1), !isNoisy, random)
        )
    : []
  if (!isNoisy) {
    return [...near, ...crowd, ...flood]
  }
  const fair = priceOf(own)
  const like = strong ? kin(own, strong, random) : own
  const traps = [0.05, 0.12, 0.2].map((share) => ({
    ...ad(jittered(like, random), Math.max(1, fair * share), false, random),
    instant: false
  }))
  const mistaken =
    fair > 40 ? [{ ...ad(jittered(like, random), fair * 0.5, false, random), instant: true }] : []
  const old = [1.3, 1.6].map((times) => ({
    ...ad(jittered(like, random), fair * times, false, random),
    listedAt: NOW - DAY * between(random, 15, 40)
  }))
  const strange = {
    ...ad(jittered(like, random), 0, false, random),
    amount: 1,
    currency: 'hinekoras-lock'
  }
  return [...near, ...crowd, ...flood, ...traps, ...mistaken, ...old, strange]
}
