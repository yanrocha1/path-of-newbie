import { fairPrice, type Priced, type PricedLine } from './fair-price.test-support'
import { RANGE, shapeOf, UNIQUES, type Base, type Unique } from './game-data.test-support'
import {
  familiesFor,
  kindOf,
  KINDS,
  mean,
  modsFor,
  numbersOf,
  valueOf,
  type Affix,
  type Piece
} from './kinds.test-support'

const bestOfLine = new Map<string, number>()
/** The best number the game gives of this line in this kind, on any base. */
function topOf(kind: string, shape: string): number {
  if (bestOfLine.size === 0) {
    KINDS.forEach((one) =>
      one.bases.forEach((base) =>
        modsFor({ kind: one.id, base }).forEach((mod) =>
          mod.lines.forEach(({ text }) => {
            const key = `${one.id} ${shapeOf(text)}`
            bestOfLine.set(key, Math.max(bestOfLine.get(key) ?? 0, valueOf(text, 1)))
          })
        )
      )
    )
  }
  return bestOfLine.get(`${kind} ${shape}`) ?? 0
}

type Totals = Readonly<Record<string, number>>
const PARTS = [
  ['ar', 'Armour', 'armour'],
  ['ev', 'Evasion', 'evasion'],
  ['es', 'EnergyShield', 'energy shield']
] as const
export type Shown = {
  readonly damage: Readonly<Record<string, readonly [number, number]>>
  readonly totals: Totals
}
const affixLines = ({
  affixes,
  corruption
}: Piece): readonly { readonly shape: string; readonly numbers: readonly number[] }[] =>
  [...affixes, ...(corruption ? [corruption] : [])].flatMap(({ mod, at }) =>
    mod.lines.map(({ text }) => ({
      shape: shapeOf(text),
      numbers: numbersOf(text, at).map(({ said }) => Number(said))
    }))
  )
/** What the game writes above the lines, with this much quality. */
export function shownOf(piece: Piece, quality = piece.quality): Shown {
  const { base, rune = 0 } = piece
  const lines = affixLines(piece)
  const more = (shape: string): number =>
    lines.filter((one) => one.shape === shape).reduce((sum, { numbers }) => sum + numbers[0], 0)
  const damage: Record<string, readonly [number, number]> = {}
  const totals: Record<string, number> = {}
  if (base.weapon.PhysicalMax) {
    totals.aps =
      Math.round(base.weapon.AttackRateBase * (100 + more('#% increased attack speed'))) / 100
    totals.crit =
      Math.round(base.weapon.CritChanceBase * (100 + more('#% increased critical hit chance'))) /
      100
    for (const element of ['Physical', 'Fire', 'Cold', 'Lightning', 'Chaos']) {
      const name = element.toLowerCase()
      const added = lines.filter(({ shape }) => shape === `adds # to # ${name} damage`)
      const times =
        element === 'Physical'
          ? (1 + (more('#% increased physical damage') + rune) / 100) * (1 + quality / 100)
          : 1
      const [low, high] = (['Min', 'Max'] as const).map((end, at) =>
        Math.round(
          ((base.weapon[element + end] ?? 0) +
            added.reduce((sum, { numbers }) => sum + numbers[at], 0)) *
            times
        )
      )
      if (high > 0) {
        damage[name] = [low, high]
      }
    }
    const each = (name: string): number => mean(damage[name] ?? [0]) * totals.aps
    totals.pdps = Math.round(each('physical') * 10) / 10
    totals.edps = Math.round((each('fire') + each('cold') + each('lightning')) * 10) / 10
    totals.cdps = Math.round(each('chaos') * 10) / 10
    totals.dps = Math.round((totals.pdps + totals.edps + totals.cdps) * 10) / 10
  }
  for (const [name, own, word] of PARTS) {
    if (base.armour[own]) {
      const percent = lines
        .filter(
          ({ shape }) =>
            /^#% increased (?:armour|evasion|energy shield)/.test(shape) &&
            !shape.includes('from') &&
            shape.includes(word)
        )
        .reduce((sum, { numbers }) => sum + numbers[0], 0)
      const flat = lines
        .filter(
          ({ shape }) =>
            shape === `# to ${word}` ||
            shape === `# to ${word} rating` ||
            shape === `# to maximum ${word}` ||
            (shape.startsWith('# to armour and evasion') && name !== 'es')
        )
        .reduce((sum, { numbers }) => sum + numbers[0], 0)
      totals[name] = Math.round(
        (base.armour[own] + flat) * (1 + (percent + rune) / 100) * (1 + quality / 100)
      )
    }
  }
  if (base.armour.BlockChance) {
    totals.block = base.armour.BlockChance
  }
  if (base.spirit) {
    totals.spirit = Math.floor(base.spirit * (1 + more('#% increased spirit') / 100))
  }
  return { damage, totals }
}

const bare = (kind: string, base: Base, affixes: readonly Affix[] = []): Piece => ({
  kind,
  base,
  rarity: 'Rare',
  affixes,
  implicitAt: 0.5,
  sockets: 0,
  quality: 0,
  itemLevel: 84,
  isCorrupted: false,
  isUnidentified: false,
  header: {}
})
const TOTAL_LINES: Readonly<Record<string, RegExp>> = {
  pdps: /^(?:#% increased physical damage|adds # to # physical damage|#% increased attack speed)$/,
  ar: /^(?:# to armour|#% increased armour(?: and [a-z ]+)?|# to armour \/ # to [a-z ]+)$/,
  ev: /^(?:# to evasion rating|#% increased (?:armour and )?evasion(?: rating)?(?: and energy shield)?|# to evasion rating \/ # to maximum energy shield|# to armour \/ # to evasion rating)$/,
  es: /^(?:# to maximum energy shield|#% increased (?:\w+ and )?energy shield|# to [a-z ]+ \/ # to maximum energy shield)$/
}
const tops = new Map<string, Totals>()
/** The best damage and defences of a kind, with the best tier of each plain line of them. */
export function topsOf(kind: string): Totals {
  const known = tops.get(kind)
  if (known) {
    return known
  }
  const found: Record<string, number> = {}
  for (const base of kindOf({ kind }).bases) {
    for (const [name, lines] of Object.entries(TOTAL_LINES)) {
      const best = [...familiesFor({ kind, base })]
        .filter(([key]) => lines.test(key.slice(7)))
        .map(([, [mod]]): Affix => ({ mod, tier: 1, at: 1, made: 'explicit' }))
      const value = shownOf(bare(kind, base, best), 20).totals[name] ?? 0
      if (value > (found[name] ?? 0)) {
        found[name] = value
      }
    }
  }
  tops.set(kind, found)
  return found
}

export const TWO_SOCKETS = /^(?:body|quarterstaff|bow|crossbow|talisman|two-\w+)$/
export const NO_SOCKETS =
  /^(?:wand|staff|sceptre|quiver|ring|amulet|belt|jewel|flask|charm|tablet|waystone|relic)$/
export const usualSockets = (kind: string): number =>
  NO_SOCKETS.test(kind) ? 0 : TWO_SOCKETS.test(kind) ? 2 : 1

const ranks = new Map<Base, number>()
function rankOf(kind: string, base: Base): number {
  if (!ranks.has(base)) {
    const { bases } = kindOf({ kind })
    bases.forEach((one) =>
      ranks.set(
        one,
        bases.filter(({ requires }) => (requires.level ?? 0) <= (one.requires.level ?? 0)).length /
          bases.length
      )
    )
  }
  return ranks.get(base) ?? 1
}

export function priced(piece: Piece): Priced {
  const { kind, base, rarity, affixes, unique, header } = piece
  const lines = affixes.flatMap(({ mod, at, made }) =>
    mod.lines.map(({ text }): PricedLine => {
      const shape = shapeOf(text)
      const top = unique ? 0 : topOf(kind, shape)
      const varies = [...text.matchAll(RANGE)].length > 0
      return {
        shape,
        quality: unique
          ? varies
            ? 0.4 + 0.6 * at
            : 0.5
          : top > 0
            ? Math.min(1, valueOf(text, at) / top)
            : 1,
        made,
        isRare: mod.file === 'Bloodmarked'
      }
    })
  )
  return {
    kind,
    rarity,
    name: unique?.name ?? base.name,
    lines,
    numbers: { ...shownOf(piece, 20).totals, ...header },
    tops: topsOf(kind),
    isCorrupted: piece.isCorrupted,
    isUnidentified: piece.isUnidentified,
    socketsAbove: piece.sockets - usualSockets(kind),
    itemLevel: piece.itemLevel,
    baseRank: rankOf(kind, base)
  }
}
/** What an iron rune says. */
export const runeText = ({ base, rune }: Piece): string =>
  base.weapon.PhysicalMax
    ? `${rune}% increased Physical Damage`
    : `${rune}% increased Armour, Evasion and Energy Shield`
export const priceOf = (piece: Piece): number => fairPrice(priced(piece)).price
export const uniquesOf = (kind: string): readonly Unique[] => {
  const names = new Set(kindOf({ kind }).bases.map(({ name }) => name))
  return UNIQUES.filter(({ base }) => names.has(base))
}
export const levelOf = ({ base, affixes, unique }: Piece): number =>
  Math.max(
    base.requires.level ?? 0,
    unique?.level ?? 0,
    ...affixes.map(({ mod }) => Math.floor(mod.level * 0.8))
  )
