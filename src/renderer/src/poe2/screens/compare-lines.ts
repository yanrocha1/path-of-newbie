import type { CompareLine } from '../system/Compare'
import type { Turn } from '../system/Numbers'
import { isBetterByMore } from './better-by-more'

const NUMBER = /[+−-]?\d+(?:[.,]\d+)*%?/g
const RANGE = /(\d[\d.,]*%?) (?:to|a) (\d[\d.,]*%?)/g
/** What only ties the number to its name. */
const TIES = /^(?:(?:to|of|de|em|ao|à)\s+)+/i
/** Left out of a name while nothing else in the two pieces has the same one. */
const SCALES = /^increased\s+/i
const SCALES_AFTER = /\s+aumentad[oa]s? em …$/i
/** Portuguese ties a range on both sides: "de 18 a 33 de dano". */
const RANGE_IN_NAME = /(?:\bde )?\d[\d.,]*%?–\d[\d.,]*%? (?:de )?/
/** 1,200 and 1.200 are both a thousand and two hundred; 1,2 and 1.2 are not. */
const THOUSANDS = /^[1-9]\d{0,2}(?:([.,])\d{3})(?:\1\d{3})*(?!\d)/

/** `kind` says whether the number is added or scales: those two are never the same line. */
export type Read = {
  name: string
  short: string
  kind: 'fixed' | 'percent' | 'line'
  value: string
  amount: number | null
}

function amountOf(value: string): number {
  const digits = value.replace(/[+−%-]/g, '')
  const plain = digits.replace(THOUSANDS, (whole) => whole.replace(/[.,]/g, '')).replace(',', '.')
  return /^[−-]/.test(value) ? -Number(plain) : Number(plain)
}

const kindOf = (value: string): Read['kind'] => (value.includes('%') ? 'percent' : 'fixed')
const capital = (words: string): string => words.slice(0, 1).toUpperCase() + words.slice(1)

/** A line of the game as a name and its number. With none, or with several, the name is the line. */
export function readLine(line: string): Read {
  const plain = line.replace(RANGE, '$1–$2')
  const range = /(\d[\d.,]*%?)–(\d[\d.,]*%?)/.exec(plain)
  if (range) {
    const name = capital(plain.replace(RANGE_IN_NAME, '')) || plain
    return {
      name,
      short: name,
      kind: kindOf(range[0]),
      value: range[0],
      amount: (amountOf(range[1]!) + amountOf(range[2]!)) / 2
    }
  }
  const found = plain.match(NUMBER) ?? []
  const [only] = found
  if (found.length !== 1 || only === undefined) {
    return { name: line, short: line, kind: 'line', value: '', amount: null }
  }
  if (!plain.startsWith(only)) {
    const name = plain.replace(only, '…')
    const short = name.replace(SCALES_AFTER, '') || name
    return { name, short, kind: kindOf(only), value: only, amount: amountOf(only) }
  }
  const rest = plain.slice(only.length).trim().replace(TIES, '')
  const name = rest ? capital(rest) : line
  return {
    name,
    short: capital(name.replace(SCALES, '') || name),
    kind: kindOf(only),
    value: only,
    amount: amountOf(only)
  }
}

function turnOf(name: string, before: number | null, after: number | null): Turn {
  const change = (after ?? 0) - (before ?? 0)
  return change === 0 || !isBetterByMore(name) ? 'same' : change > 0 ? 'better' : 'worse'
}

/** What two pieces give, line by line, by what each line is about. `words` say that a line without
 *  a number is there or not. */
export function compareLines(
  before: readonly string[],
  after: readonly string[],
  words: { has: string; hasNot: string }
): readonly CompareLine[] {
  const both = new Map<string, { before?: Read; after?: Read }>()
  for (const [side, lines] of [
    // What the piece of the build gives comes first, and what is lost with it after.
    ['after', after],
    ['before', before]
  ] as const) {
    for (const line of lines) {
      const one = readLine(line)
      // The same thing twice in a piece keeps its two lines.
      let key = `${one.kind} ${one.name}`
      while (both.get(key)?.[side]) {
        key += '\u200b'
      }
      both.set(key, { ...both.get(key), [side]: one })
    }
  }
  const known = [...both.values()].map((pair) => pair.before ?? pair.after!)
  return [...both.values()].map((pair, at) => {
    const own = known[at]!
    const isAlone = known.every(
      (one) => one === own || one.short !== own.short || one.name === own.name
    )
    const name = isAlone ? own.short : own.name
    const said = (one: Read | undefined): string =>
      own.amount === null ? (one ? words.has : words.hasNot) : (one?.value ?? '0')
    return {
      name,
      before: said(pair.before),
      after: said(pair.after),
      turn:
        own.amount === null
          ? 'same'
          : turnOf(own.name, pair.before?.amount ?? null, pair.after?.amount ?? null)
    }
  })
}
