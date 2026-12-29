import {
  between,
  bell,
  randomOf,
  type Random
} from '../../../../shared/poe2/trade/pretend-kinds.test-support'
import collection from './goods.test-fixture.json'
import {
  RATES,
  siteRate,
  type Piece,
  type PieceLine,
  type PretendAd
} from './pretend-piece.test-support'

/** Why it costs what it costs: a line the app does not know, some lines together, or one number at its top. */
export const WHYS = ['rare-line', 'combination', 'top-number'] as const
export type Why = (typeof WHYS)[number]

export type Good = {
  readonly id: string
  readonly why: Why
  readonly note?: string
  /** Hidden from the app: what one like it really sells for. */
  readonly fair: readonly [amount: number, currency: string]
  readonly category: string
  readonly base: string
  readonly otherBases: readonly string[]
  readonly name?: string
  readonly rarity: string
  readonly itemLevel: number
  readonly level: number
  readonly sockets: number
  readonly corrupted: boolean
  readonly numbers: Readonly<Record<string, number>>
  /** What makes the price: a line, a number of the piece, its sockets or its level. */
  readonly keys: readonly string[]
  readonly own: readonly string[]
  readonly others: readonly string[]
  /** Of a unique: how far each line goes. */
  readonly ranges?: readonly string[]
  /** How fast the price falls below its number, and what is left of it without the line. */
  readonly steep?: number
  readonly without?: number
  readonly text: readonly string[]
}

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: JSON widens the pairs and the words, and the tests go through every good.
export const GOODS = collection.goods as unknown as readonly Good[]
export const NOW = Date.parse('2030-01-01T12:00:00Z')
const DAY = 86_400_000

export const fairOf = ({ fair: [amount, currency] }: Good): number => amount * RATES[currency]

/** The game ends each line with \r\n, but for the header of a mod, which ends with \n alone. */
export const copiedText = ({ text }: Good): string =>
  text.map((line) => line + (/^\{.*\}$/.test(line) ? '\n' : '\r\n')).join('')

const MARK = /\{(-?[\d.]+)(?:-(-?[\d.]+))?\}/g
const split = (said: string): readonly [stat: string, text: string] => {
  const at = said.indexOf(' | ')
  return [said.slice(0, at), said.slice(at + 3)]
}
const digits = (said: string): number => said.split('.')[1]?.length ?? 0
const numberAt = (stat: string): string => stat.slice(stat.indexOf('.') + 1)

/** The line with each number drawn from its range. */
function drawn(said: string, random: Random): PieceLine {
  const [stat, text] = split(said)
  const at = random()
  return {
    stat,
    text: text.replaceAll(MARK, (_, low: string, high?: string) =>
      high === undefined
        ? low
        : (Number(low) + (Number(high) - Number(low)) * at).toFixed(
            Math.max(digits(low), digits(high))
          )
    )
  }
}
/** The line with this share of each number of the item's own. */
function shared(said: string, share: number): PieceLine {
  const [stat, text] = split(said)
  return {
    stat,
    text: text.replaceAll(MARK, (_, value: string) => {
      const most = 10 ** digits(value)
      return String(Math.max(1, Math.round(Number(value) * share * most)) / most)
    })
  }
}
const firstNumber = (text: string): number | null => {
  const [, value] = /\{?(-?[\d.]+)/.exec(text) ?? []
  return value === undefined ? null : Number(value)
}

const pick = <T>(random: Random, all: readonly T[]): T => all[Math.floor(random() * all.length)]
function some<T>(random: Random, all: readonly T[], many: number): readonly T[] {
  const left = [...all]
  return Array.from({ length: Math.min(many, left.length) }, () =>
    left.splice(Math.floor(random() * left.length), 1)
  ).flat()
}

const isLineKey = (key: string): boolean => key.includes('.')
/** How much of each key a piece has: 1 is as much as the item, and null is none of it. */
type Shares = Readonly<Record<string, number | null>>

const STEEP = 6
const WITHOUT = { 'rare-line': 0.02, combination: 0.12, 'top-number': 0.05 } as const
/** Part of the fair price that a piece with these shares is worth. */
function worthOf(good: Good, shares: Shares): number {
  const { steep = STEEP, without = WITHOUT[good.why] } = good
  return good.keys.reduce((worth, key) => {
    const share = shares[key]
    return worth * (share === null ? without : share > 1 ? share ** (steep / 2) : share ** steep)
  }, 1)
}

const hasNumber = (good: Good, key: string): boolean => {
  if (!isLineKey(key)) {
    return true
  }
  const own = good.own.find((said) => numberAt(split(said)[0]) === numberAt(key))
  const value = own?.includes('{')
    ? firstNumber(split(own)[1].slice(split(own)[1].indexOf('{')))
    : null
  // Of a line as "+1 to Level", less is another line of the site's.
  return value !== null && value > 5
}

/** A piece of the same kind, with this much of what makes the price, and the rest by lot. */
function pieceOf(good: Good, shares: Shares, random: Random): Piece {
  const isKey = (said: string): boolean =>
    good.keys.some((key) => isLineKey(key) && numberAt(key) === numberAt(split(said)[0]))
  const numberShare = Math.min(...good.keys.map((key) => (isLineKey(key) ? 1 : (shares[key] ?? 1))))
  const hasNumberKey = good.keys.some((key) => key in good.numbers)
  const lines = good.own.flatMap((said, at): PieceLine[] => {
    const [stat] = split(said)
    if (/^(?:implicit|enchant)\./.test(stat)) {
      return [shared(said, 1)]
    }
    if (isKey(said)) {
      const key = good.keys.find((one) => numberAt(one) === numberAt(stat)) ?? stat
      const share = shares[key]
      if (share !== null) {
        return [shared(said, share)]
      }
      // The same line, but not made in the way that is paid for.
      return key.startsWith('fractured.') && random() < 0.6
        ? [{ ...shared(said, 1), stat: `explicit.${numberAt(stat)}` }]
        : []
    }
    if (good.ranges) {
      return [drawn(good.ranges[at], random)]
    }
    // Its damage and its defences come from these.
    if (hasNumberKey && random() < 0.85) {
      return [shared(said, Math.sqrt(numberShare) * between(random, 0.95, 1.05))]
    }
    return random() < 0.35 ? [shared(said, between(random, 0.6, 1.15))] : []
  })
  const isWhole = good.rarity === 'Magic' || good.rarity === 'Normal'
  const most = isWhole ? good.own.length : 6
  const more = some(random, good.others, Math.max(0, most - lines.length - Number(random() < 0.5)))
  const rest = between(random, 0.75, 1.2)
  return {
    category: good.category,
    base: good.otherBases.length > 0 && random() < 0.55 ? pick(random, good.otherBases) : good.base,
    ...(good.name && { name: good.name }),
    rarity: good.rarity,
    itemLevel:
      shares.ilvl == null
        ? Math.round(between(random, 74, 84))
        : Math.round(good.itemLevel * shares.ilvl),
    level: Math.max(1, Math.round(good.level - between(random, 0, 6))),
    sockets:
      shares.rune_sockets == null ? good.sockets : Math.round(good.sockets * shares.rune_sockets),
    quality: Object.keys(good.numbers).length > 0 && random() < 0.6 ? 20 : 0,
    corrupted: good.corrupted,
    lines: [...lines, ...(good.ranges ? [] : more.map((said) => drawn(said, random)))],
    numbers: Object.fromEntries(
      Object.entries(good.numbers).map(([name, value]) => {
        const isFixed = ['aps', 'crit', 'block'].includes(name)
        const share = shares[name] ?? (isFixed ? 1 : hasNumberKey ? numberShare : rest)
        return [name, value < 20 ? value : Math.round(value * share)]
      })
    )
  }
}

/** As people write a price: in the coin that gives a small round number. */
function asked(exalted: number): { amount: number; currency: string } {
  const [currency, amount] =
    exalted >= 0.9 * RATES.divine
      ? ['divine', exalted / RATES.divine]
      : exalted >= 1.2 * RATES.chaos
        ? ['chaos', exalted / RATES.chaos]
        : ['exalted', exalted]
  return {
    amount: amount < 3 ? Math.max(1, Math.round(amount * 10) / 10) : Math.round(amount),
    currency
  }
}

const STRANGE = ['annul', 'regal', 'vaal', 'fracturing-orb'] as const

/** Everything for sale of the kind of this good: a flood of cheap ones that look like it, those that are
 *  as good, some better, and what every market has: bait, old ads and strange coins. */
export function marketOf(good: Good): readonly PretendAd[] {
  const random = randomOf(1000 + GOODS.indexOf(good))
  const fair = fairOf(good)
  let sellers = 0
  const ads: PretendAd[] = []
  const put = (piece: Piece, exalted: number, more: Partial<PretendAd> = {}): void => {
    const isStrange = random() < 0.04
    const coin = pick(random, STRANGE)
    const price = Math.max(1, exalted)
    ads.push({
      piece,
      ...(isStrange && price > siteRate(coin) * 0.8
        ? { amount: Math.max(1, Math.round(price / siteRate(coin))), currency: coin }
        : asked(price)),
      instant: random() < 0.8,
      // One in ten sells more than one of these.
      seller: `Pretend#${random() < 0.1 ? sellers : (sellers += 1)}`,
      listedAt: NOW - between(random, 0.02, 6) * DAY,
      standsFor: 1,
      ...more
    })
  }
  const all = (share: (key: string) => number | null): Shares =>
    Object.fromEntries(
      good.keys.map((key) => {
        const one = share(key)
        // An item level does not go much above, and "+1" is there or not.
        const isWhole = key === 'ilvl' ? (one ?? 0) > 0.97 : !hasNumber(good, key)
        return [key, one !== null && isWhole ? 1 : one]
      })
    )

  // The flood. Never as much of everything as the item has.
  const flood = 900
  for (let at = 0; at < flood; at += 1) {
    const lacking = some(random, good.keys, 1 + Math.floor(random() ** 1.5 * good.keys.length))
    const shares = all((key) => {
      if (key === 'rune_sockets') {
        return lacking.includes(key) ? pick(random, [1 / 3, 2 / 3]) : 1
      }
      if (key === 'ilvl') {
        return lacking.includes(key) ? between(random, 0.9, 0.97) : 1
      }
      const isThere = isLineKey(key) ? !lacking.includes(key) : true
      const isLow = lacking.includes(key) && !isLineKey(key)
      // A number is always there, and so are the lines of a unique: they are only lower.
      return isLow || (good.ranges && lacking.includes(key))
        ? between(random, 0.4, 0.95)
        : isThere
          ? between(random, 0.6, 1.05)
          : null
    })
    const junk = Math.exp(between(random, 0, Math.max(0.7, Math.log(0.04 * fair))))
    const worth = fair * worthOf(good, shares) * Math.exp(0.25 * bell(random))
    put(pieceOf(good, shares, random), Math.max(junk, worth), {
      standsFor: Math.ceil(between(random, 1, 30))
    })
  }
  // Rare ones with what a magic one has, and nowhere to put the rest.
  if (good.rarity === 'Normal' || good.category === 'weapon.crossbow') {
    for (let at = 0; good.rarity !== 'Rare' && at < 60; at += 1) {
      const piece = pieceOf(
        good,
        all(() => between(random, 0.9, 1)),
        random
      )
      const lines = [
        ...piece.lines,
        ...some(random, good.others, 4).map((one) => drawn(one, random))
      ]
      put({ ...piece, rarity: 'Rare', lines }, fair * between(random, 0.03, 0.15))
    }
  }
  // As good as it, at what it is worth.
  const equals = Math.round(between(random, 26, 44))
  for (let at = 0; at < equals; at += 1) {
    const shares = all(() => between(random, 0.98, 1.05))
    const isOld = random() < 0.2
    const many = isOld ? between(random, 1.3, 3) : Math.exp(0.14 * bell(random))
    put(pieceOf(good, shares, random), fair * worthOf(good, shares) * many, {
      ...(isOld && { listedAt: NOW - between(random, 20, 70) * DAY }),
      instant: random() < 0.85
    })
  }
  for (let at = 0; at < 14; at += 1) {
    const shares = all(() => between(random, 1.06, 1.25))
    put(pieceOf(good, shares, random), fair * worthOf(good, shares) * Math.exp(0.2 * bell(random)))
  }
  // Bait: one or two that can even be bought at once, and many whose seller never answers.
  const own = (): Piece =>
    pieceOf(
      good,
      all(() => 1),
      random
    )
  const baits = random() < 0.5 ? 1 : 2
  for (let at = 0; at < baits; at += 1) {
    put(own(), fair * between(random, 0.01, 0.03), {
      ...asked(Math.max(1, fair * 0.02)),
      instant: true
    })
  }
  for (let at = 0; at < 12; at += 1) {
    put(own(), fair * between(random, 0.01, 0.3), { instant: false })
  }
  // Forgotten since before the price went up.
  if (random() < 0.5) {
    put(own(), fair * 0.55, { listedAt: NOW - 45 * DAY, instant: true })
  }
  return ads
}
