import type { CompareLine } from '../system/Compare'
import type { Turn } from '../system/Numbers'

const NUMBER = /[+−-]?\d+(?:[.,]\d+)*%?/g
const RANGE = /(\d[\d.,]*%?) (?:to|a) (\d[\d.,]*%?)/g
/** More of these is not better, or nobody can tell: no arrow for them. */
const NOT_BY_MORE =
  /reduced|less|taken|requirement|cost|reserv|reduz|menos|sofrid|recebid|requisit|custo/i
/** What only ties the number to its name. */
const TIES = /^(?:(?:to|of|de|em|ao|à|increased)\s+)+/i

export type Read = { name: string; value: string; amount: number | null }

const amountOf = (value: string): number =>
  Number(value.replace('−', '-').replace('%', '').replace(',', '.'))

/** A line of the game as a name and its number. With none, or with several, the name is the line. */
export function readLine(line: string): Read {
  const plain = line.replace(RANGE, '$1–$2')
  const range = /(\d[\d.,]*%?)–(\d[\d.,]*%?)/.exec(plain)
  if (range) {
    const name = plain.replace(`${range[0]} `, '')
    return {
      name,
      value: range[0],
      amount: (amountOf(range[1]!) + amountOf(range[2]!)) / 2
    }
  }
  const found = plain.match(NUMBER) ?? []
  const [only] = found
  if (found.length !== 1 || only === undefined) {
    return { name: line, value: '', amount: null }
  }
  if (!plain.startsWith(only)) {
    return { name: plain.replace(only, '…'), value: only, amount: amountOf(only) }
  }
  const rest = plain.slice(only.length).trim().replace(TIES, '')
  return {
    name: rest ? rest[0]!.toUpperCase() + rest.slice(1) : line,
    value: only,
    amount: amountOf(only)
  }
}

function turnOf(name: string, before: number | null, after: number | null): Turn {
  const change = (after ?? 0) - (before ?? 0)
  return change === 0 || NOT_BY_MORE.test(name) ? 'same' : change > 0 ? 'better' : 'worse'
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
      let key = one.name
      while (both.get(key)?.[side]) {
        key += '\u200b'
      }
      both.set(key, { ...both.get(key), [side]: one })
    }
  }
  return [...both].map(([name, pair]) => {
    const known = pair.before ?? pair.after!
    const said = (one: Read | undefined): string =>
      known.amount === null ? (one ? words.has : words.hasNot) : (one?.value ?? '0')
    return {
      name,
      before: said(pair.before),
      after: said(pair.after),
      turn:
        known.amount === null
          ? 'same'
          : turnOf(name, pair.before?.amount ?? null, pair.after?.amount ?? null)
    }
  })
}
