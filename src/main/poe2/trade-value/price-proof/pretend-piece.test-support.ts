import { STAT_TEXTS } from './trade-stat-texts.test-support'

/** In exalted, for the engine and for the order of the ads alike. */
export const RATES: Readonly<Record<string, number>> = {
  exalted: 1,
  chaos: 17.86,
  divine: 353.9,
  vaal: 1.6,
  regal: 0.4,
  annul: 95
}
/** The site knows how to put these in order; the app has no rate for them. */
const ONLY_OF_SITE: Readonly<Record<string, number>> = {
  'fracturing-orb': 260,
  'hinekoras-lock': 9e4
}
export const siteRate = (currency: string): number => RATES[currency] ?? ONLY_OF_SITE[currency] ?? 1

export type PieceLine = {
  /** As "explicit.stat_1", or "fractured.stat_1" when it was made so. */
  readonly stat: string
  readonly text: string
}
export type Piece = {
  readonly category: string
  readonly base: string
  readonly name?: string
  readonly rarity: string
  readonly itemLevel: number
  readonly level: number
  readonly sockets: number
  readonly quality: number
  readonly corrupted: boolean
  readonly lines: readonly PieceLine[]
  /** What the site counts of the piece itself, by the names of its filters. */
  readonly numbers: Readonly<Record<string, number>>
}
export type PretendAd = {
  readonly piece: Piece
  readonly amount: number
  readonly currency: string
  /** Bought at once. */
  readonly instant: boolean
  readonly seller: string
  readonly listedAt: number
  /** For how many others of the same kind it stands in the total. */
  readonly standsFor: number
}

export type Raw = Readonly<Record<string, unknown>>
const isRecord = (raw: unknown): raw is Raw => typeof raw === 'object' && raw !== null
export const record = (raw: unknown): Raw => (isRecord(raw) ? raw : {})
export const list = (raw: unknown): readonly unknown[] => (Array.isArray(raw) ? raw : [])

/** What the pretend site does not know how to answer. The proof fails on it instead of blaming the app. */
export class NotKnown extends Error {}

export const isIn = (value: number | null | undefined, range: unknown): boolean => {
  const { min, max } = record(range)
  if (typeof min !== 'number' && typeof max !== 'number') {
    return value !== undefined
  }
  return (
    typeof value === 'number' &&
    (typeof min !== 'number' || value >= min) &&
    (typeof max !== 'number' || value <= max)
  )
}

const LESS = /\b(?:reduced|less)\b/
/** The site takes the middle of "Adds # to #", and what is written as reduced for a negative. */
export function valueOf({ stat, text }: PieceLine): number | null {
  const said = STAT_TEXTS.get(stat) ?? ''
  const fixed = new Set(said.match(/\d+(?:\.\d+)?/g))
  const numbers = (text.match(/[+-]?\d+(?:\.\d+)?/g) ?? [])
    .filter((one) => !fixed.has(one))
    .map(Number)
  const middle = numbers.reduce((sum, one) => sum + one, 0) / numbers.length
  return numbers.length === 0 ? null : LESS.test(text) && !LESS.test(said) ? -middle : middle
}

const MADE = ['fractured', 'crafted', 'desecrated']
/** Undefined when it has none. An "explicit" id takes the line however it was made. */
function statOf({ lines }: Piece, id: string): number | null | undefined {
  const [kind, number] = id.split('.')
  const same = lines.filter(({ stat }) => {
    const [made, own] = stat.split('.')
    return own === number && (made === kind || (kind === 'explicit' && MADE.includes(made)))
  })
  if (same.length === 0) {
    return undefined
  }
  const values = same.flatMap((line) => valueOf(line) ?? [])
  return values.length === 0 ? null : values.reduce((sum, one) => sum + one, 0)
}

const sumOf = (piece: Piece, line: RegExp): number =>
  piece.lines
    .filter(({ text }) => line.test(text))
    .reduce((sum, one) => sum + (valueOf(one) ?? 0), 0)
const KINDS = ['fire', 'cold', 'lightning'] as const
const resistance = (piece: Piece, kind: string): number =>
  sumOf(
    piece,
    new RegExp(`^[+-]?[\\d.]+% to (?:${kind}|${kind} and \\w+|\\w+ and ${kind}) Resistances?$`, 'i')
  ) + (kind === 'chaos' ? 0 : sumOf(piece, /^[+-]?[\d.]+% to all Elemental Resistances$/))
const attribute = (piece: Piece, name: string): number =>
  sumOf(
    piece,
    new RegExp(`^[+-]?\\d+ to (?:${name}|${name} and \\w+|\\w+ and ${name}|all Attributes)$`, 'i')
  )
const elemental = (piece: Piece): number =>
  KINDS.reduce((sum, kind) => sum + resistance(piece, kind), 0)
const PSEUDO: Readonly<Record<string, (piece: Piece) => number>> = {
  pseudo_total_elemental_resistance: elemental,
  pseudo_total_resistance: (piece) => elemental(piece) + resistance(piece, 'chaos'),
  pseudo_total_fire_resistance: (piece) => resistance(piece, 'fire'),
  pseudo_total_cold_resistance: (piece) => resistance(piece, 'cold'),
  pseudo_total_lightning_resistance: (piece) => resistance(piece, 'lightning'),
  pseudo_total_chaos_resistance: (piece) => resistance(piece, 'chaos'),
  pseudo_total_strength: (piece) => attribute(piece, 'Strength'),
  pseudo_total_dexterity: (piece) => attribute(piece, 'Dexterity'),
  pseudo_total_intelligence: (piece) => attribute(piece, 'Intelligence'),
  pseudo_total_life: (piece) =>
    sumOf(piece, /^[+-]?\d+ to maximum Life$/) + 2 * attribute(piece, 'Strength'),
  pseudo_total_mana: (piece) =>
    sumOf(piece, /^[+-]?\d+ to maximum Mana$/) + 2 * attribute(piece, 'Intelligence'),
  pseudo_total_energy_shield: (piece) => sumOf(piece, /^[+-]?\d+ to maximum Energy Shield$/),
  pseudo_increased_energy_shield: (piece) => sumOf(piece, /^\d+% increased maximum Energy Shield$/),
  pseudo_increased_movement_speed: (piece) => sumOf(piece, /^\d+% increased Movement Speed$/),
  pseudo_number_of_uses_remaining: (piece) => sumOf(piece, /uses? remaining$/),
  pseudo_number_of_fractured_mods: (piece) => madeSo(piece, 'fractured'),
  pseudo_number_of_crafted_mods: (piece) => madeSo(piece, 'crafted'),
  pseudo_number_of_desecrated_mods: (piece) => madeSo(piece, 'desecrated')
}
export const madeSo = ({ lines }: Piece, kind: string): number =>
  lines.filter(({ stat }) => stat.startsWith(`${kind}.`)).length

function askedStat(piece: Piece, id: unknown): number | null | undefined {
  if (typeof id !== 'string' || !STAT_TEXTS.has(id)) {
    throw new NotKnown(`stat ${String(id)}`)
  }
  if (!id.startsWith('pseudo.')) {
    return statOf(piece, id)
  }
  const pseudo = PSEUDO[id.slice('pseudo.'.length)]
  if (!pseudo) {
    throw new NotKnown(`stat ${id}`)
  }
  return pseudo(piece) || undefined
}

export const isOn = (raw: unknown): boolean => record(raw).disabled !== true
export function fitsGroup(piece: Piece, raw: unknown): boolean {
  const { type = 'and', filters, value } = record(raw)
  const asked = list(filters).filter(isOn).map(record)
  const answers = asked.map((one) => isIn(askedStat(piece, one.id), one.value))
  switch (type) {
    case 'and':
      return answers.every(Boolean)
    case 'not':
      return !answers.some(Boolean)
    case 'count':
      return isIn(answers.filter(Boolean).length, value)
    case 'weight':
    case 'weight2': {
      const sum = asked.reduce((all, one) => {
        const { weight = 1 } = record(one.value)
        return all + (askedStat(piece, one.id) ?? 0) * Number(weight)
      }, 0)
      return isIn(sum, value)
    }
    default:
      throw new NotKnown(`group ${String(type)}`)
  }
}
