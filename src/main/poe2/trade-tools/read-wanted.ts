import {
  ANY_PIECES,
  LEAST_OF,
  MECHANIC_NAMES,
  MOST_OF,
  OTHER_NUMBERS,
  WAYSTONE_FIELDS,
  type AskedLine,
  type WantedItem
} from '../../../shared/poe2/trade-tools'
import { SHORT_NAMES } from '../../../shared/poe2/prices'

const MOST_LINES = 10
const LONGEST = 200

/** What the AI wrote wrong, in words that let it correct it. */
export class WrongAsk extends Error {}

const text = (raw: unknown, field: string): string | undefined => {
  if (raw === undefined || raw === null || raw === '') {
    return undefined
  }
  if (typeof raw !== 'string' || raw.length > LONGEST) {
    throw new WrongAsk(`"${field}" must be a short text.`)
  }
  return raw.trim()
}
const number = (raw: unknown, field: string): number | undefined => {
  if (raw === undefined || raw === null || raw === '') {
    return undefined
  }
  const value = typeof raw === 'string' && /^\s*-?\d+(?:\.\d+)?\s*$/.test(raw) ? Number(raw) : raw
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > 1e7) {
    throw new WrongAsk(`"${field}" must be a number.`)
  }
  return value
}

/** What nothing in the game goes beyond: asking the site for more would only spend a search. */
const HIGHEST: Readonly<Record<string, number>> = {
  max_level: 100,
  min_block: 100,
  min_rune_sockets: 10,
  min_gem_level: 40,
  min_quality: 100,
  min_revives: 10
}
/** Zero is how some AIs leave a number out. */
function amount(raw: unknown, field: string): number | undefined {
  const value = number(raw, field)
  if (value !== undefined && (value < 0 || value > (HIGHEST[field] ?? Infinity))) {
    throw new WrongAsk(
      `"${field}" cannot be ${value}. Leave it out when the player asked for none.`
    )
  }
  return value === 0 && !MAY_BE_NONE.has(field) ? undefined : value
}
const MAY_BE_NONE: ReadonlySet<string> = new Set([
  'max_strength',
  'max_dexterity',
  'max_intelligence'
])

function oneOf<T extends string>(raw: unknown, field: string, names: readonly T[]): T | undefined {
  const said = text(raw, field)?.toLowerCase()
  const found = names.find((one) => one === said)
  if (said !== undefined && found === undefined) {
    throw new WrongAsk(`"${field}" must be one of: ${names.join(', ')}.`)
  }
  return found
}

function askedLines(raw: unknown, field: string): readonly AskedLine[] {
  if (raw === undefined || raw === null) {
    return []
  }
  if (!Array.isArray(raw) || raw.length > MOST_LINES) {
    throw new WrongAsk(`"${field}" must be a list of up to ${MOST_LINES} lines.`)
  }
  return raw.map((one: unknown) => {
    const { line, min, max } = (typeof one === 'string' ? { line: one } : (one ?? {})) as Record<
      string,
      unknown
    >
    const said = text(line, 'line')
    if (!said) {
      throw new WrongAsk(`Each of "${field}" needs its "line".`)
    }
    const [least, most] = [number(min, 'min'), number(max, 'max')]
    if (least !== undefined && most !== undefined && least > most) {
      throw new WrongAsk(`Of "${said}", "min" is above "max".`)
    }
    return {
      line: said,
      ...(least !== undefined && { min: least }),
      ...(most !== undefined && { max: most })
    }
  })
}

/** Each short name of the site, by the other ways people write it: any other would be refused there. */
const CURRENCIES: Readonly<Record<string, readonly string[]>> = {
  exalted: ['ex', 'exa', 'exalt', 'exaltado', 'exalted orb', 'orbe exaltado'],
  divine: ['div', 'divino', 'divine orb', 'orbe divino'],
  chaos: ['caos', 'chaos orb', 'orbe do caos'],
  ...Object.fromEntries(
    Object.entries(SHORT_NAMES).map(([short, name]) => [short, [name.toLowerCase()]])
  )
}

function currencyIn(raw: unknown): string {
  const said = (text(raw, 'currency') ?? 'exalted').toLowerCase()
  const ways = [said, said.replace(/s$/, ''), said.replace(/^(orbe?)s /, '$1 ').replace(/s$/, '')]
  const found = Object.entries(CURRENCIES).find(([short, others]) =>
    ways.some((one) => one === short || others.includes(one))
  )
  if (!found) {
    throw new WrongAsk(`"currency" must be one of: ${Object.keys(CURRENCIES).join(', ')}.`)
  }
  return found[0]
}

export function readWanted(raw: Record<string, unknown>): WantedItem {
  const piece = oneOf(raw.piece, 'piece', ANY_PIECES)
  const mechanic = oneOf(raw.mechanic, 'mechanic', MECHANIC_NAMES)
  const [base, unique] = [text(raw.base, 'base'), text(raw.unique, 'unique')]
  const maxPrice = amount(raw.max_price, 'max_price')
  const currency = currencyIn(raw.currency)
  const fields = [
    ...Object.keys(MOST_OF),
    ...Object.keys(LEAST_OF),
    ...OTHER_NUMBERS,
    ...WAYSTONE_FIELDS
  ]
  return {
    ...(piece !== undefined && { piece }),
    ...(mechanic !== undefined && { mechanic }),
    ...(base !== undefined && { base }),
    ...(unique !== undefined && { unique }),
    lines: askedLines(raw.lines, 'lines'),
    unwanted: askedLines(raw.without, 'without'),
    numbers: Object.fromEntries(
      fields.flatMap((field) => {
        const value = amount(raw[field], field)
        return value === undefined ? [] : [[field, value]]
      })
    ),
    ...(maxPrice !== undefined && { maxPrice }),
    currency,
    instantOnly: raw.instant_only !== false,
    corruptedToo: raw.corrupted_too === true,
    isOpen: raw.open_search === true
  }
}
