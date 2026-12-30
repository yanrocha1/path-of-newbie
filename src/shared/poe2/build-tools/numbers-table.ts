import {
  DAMAGE_FROM,
  NUMBERS_OF,
  TABLE_NUMBERS,
  type PathNumbers,
  type TableNumber
} from '../paths/path-numbers'
import { numbersThatMatter, pathTable } from '../paths/path-rows'
import { USE_MARK } from '../use-build'
import { OFFER_MARK } from './offer-receipt'

// poe2: one text for both: the AI reads the numbers here, and the conversation draws its table from the
// same lines, so the two never disagree.

/** A path before, and those to compare with it: all by one engine, at the level each one says. */
export type NumbersTable = {
  readonly now: PathNumbers
  readonly options: readonly PathNumbers[]
}

/** Whether there is anything to compare: a number known before and after that is not the same. With one
 *  side alone, whether any number is known. */
export function saysSomething({ now, options }: NumbersTable): boolean {
  return options.length === 0
    ? TABLE_NUMBERS.some((id) => now.values[id] !== null)
    : pathTable(now, options).changed.some(({ before, cells }) =>
        cells.some(({ value }) => before !== null && value !== null && value !== before)
      )
}

const START = '[engine numbers]'
const END = '[end of numbers]'
const SHOWN = 'the player sees this table'
const NOT_INFORMED = 'not informed'
const ESTIMATE = 'damage is an estimate of the app'
const NO_DAMAGE = 'damage the app cannot calculate whole'
const LONGEST_NAME = 80
export const MOST_OPTIONS = 4

/** A name in one line that cannot be taken for a part of the table. */
export const plainName = (name: string): string =>
  name
    .replace(/[\p{C}\s|"\\[\]<>]+/gu, ' ')
    .trim()
    .slice(0, LONGEST_NAME)
    .trim()

const shown = (value: number | null): string => (value === null ? NOT_INFORMED : String(value))

const said = ({ values, chaosImmune }: PathNumbers, id: TableNumber): string =>
  chaosImmune && (id === 'chaos_resistance' || id === 'max_chaos_hit')
    ? 'immune'
    : shown(values[id])

const listed = (all: readonly string[]): string => all.map(plainName).join(', ') || 'none'

/** `isShown`: false for what was only calculated to answer better, which the conversation never draws. */
export function numbersText({ now, options }: NumbersTable, isShown = true): string {
  const all = [now, ...options]
  const { changed, rest } = pathTable(now, options)
  const line = (label: string, cell: (one: PathNumbers) => string): string =>
    `${label}: ${all.map(cell).join(' | ')}`
  return [
    START,
    `${SHOWN}: ${isShown ? 'yes' : 'no'}`,
    line('of', ({ of }) => of),
    line('path', ({ name }) => plainName(name) || '-'),
    line('draft', ({ draft }) => draft || '-'),
    line('level', ({ level }) => shown(level)),
    line('elemental resistance penalty', ({ penalty }) => shown(penalty)),
    line('main skill', ({ skill }) => plainName(skill) || NOT_INFORMED),
    line('main skill damage of', ({ damageFrom }) => damageFrom),
    line('total damage of', ({ totalFrom }) => totalFrom ?? NOT_INFORMED),
    line('immune to chaos', ({ chaosImmune }) => (chaosImmune ? 'yes' : 'no')),
    ...(all.some(({ isEstimate }) => isEstimate)
      ? [line(ESTIMATE, ({ isEstimate }) => (isEstimate ? 'yes' : 'no'))]
      : []),
    ...(all.some(({ unknownDamage }) => unknownDamage)
      ? [line(NO_DAMAGE, ({ unknownDamage }) => unknownDamage ?? 'no')]
      : []),
    line('matters', (one) => numbersThatMatter(one).join(' ')),
    line('not counted by the engine', ({ notCounted }) => listed(notCounted)),
    ...[...changed, ...rest]
      .toSorted((one, other) => TABLE_NUMBERS.indexOf(one.id) - TABLE_NUMBERS.indexOf(other.id))
      .map(({ id, cells }) => {
        const values = options.map((one, at) => {
          const change = cells[at]?.change ?? 0
          return `${said(one, id)}${change ? ` (${change > 0 ? '+' : ''}${change})` : ''}`
        })
        return `${id}: ${[said(now, id), ...values].join(' | ')}`
      }),
    END
  ].join('\n')
}

/** An answer whose first lines alone the conversation may draw: the words of an item or a build after
 *  them are never taken for a table or a card. */
export function onlyOwnReceipts(answer: string): string {
  const own = answer.startsWith(START)
    ? answer.indexOf(END) + END.length
    : answer.startsWith(OFFER_MARK)
      ? OFFER_MARK.length
      : answer.startsWith(USE_MARK)
        ? USE_MARK.length
        : 0
  const rest = [START, END, OFFER_MARK, USE_MARK].reduce(
    (text, mark) => text.replaceAll(mark, mark.replace('[', '(').replace(']', ')')),
    answer.slice(own)
  )
  return answer.slice(0, own) + rest
}

const numberIn = (cell: string | undefined): number | null => {
  const found = /^-?\d+(?:\.\d+)?/.exec(cell ?? '')?.[0]
  return found === undefined ? null : Number(found)
}

/** The table the conversation draws. An answer kept by an older version does not say whether to show it,
 *  and every table was shown then. */
export function shownNumbersIn(output: string): NumbersTable | null {
  const text = output.replaceAll('\\n', '\n')
  const from = text.indexOf(START)
  const isHidden = text.slice(from, text.indexOf(END, from)).includes(`\n${SHOWN}: no\n`)
  return isHidden ? null : numbersIn(output)
}

/** Whether it says that the person is to see it, which an older answer never does. */
export const isSaidShown = (output: string): boolean =>
  output.replaceAll('\\n', '\n').includes(`\n${SHOWN}: yes\n`)

/** The table in an answer of ours, or null when it has none. An AI program may hand the answer back
 *  wrapped in JSON, with each line break written as two letters. */
export function numbersIn(output: string): NumbersTable | null {
  const text = output.replaceAll('\\n', '\n')
  const from = text.indexOf(START)
  const to = text.indexOf(END, from)
  if (from === -1 || to === -1) {
    return null
  }
  const fields = new Map<string, readonly string[]>()
  for (const line of text.slice(from + START.length, to).split('\n')) {
    const at = line.indexOf(': ')
    if (at > 0) {
      fields.set(
        line.slice(0, at),
        line
          .slice(at + 2)
          .split('|')
          .map((cell) => cell.trim())
      )
    }
  }
  const pathAt = (at: number): PathNumbers | null => {
    const cell = (label: string): string => fields.get(label)?.[at] ?? ''
    const said = (label: string, nothing: string): string =>
      cell(label) === nothing ? '' : cell(label)
    const of = NUMBERS_OF.find((one) => one === cell('of'))
    if (!of) {
      return null
    }
    const why = (['stored', 'zero'] as const).find((one) => one === cell(NO_DAMAGE))
    return {
      of,
      name: said('path', '-'),
      draft: said('draft', '-'),
      level: numberIn(cell('level')),
      penalty: numberIn(cell('elemental resistance penalty')),
      skill: said('main skill', NOT_INFORMED),
      damageFrom: cell('main skill damage of') === 'minion' ? 'minion' : 'player',
      totalFrom: DAMAGE_FROM.find((one) => one === cell('total damage of')) ?? null,
      chaosImmune: cell('immune to chaos') === 'yes',
      ...(cell(ESTIMATE) === 'yes' && { isEstimate: true }),
      ...(why && { unknownDamage: why }),
      notCounted: said('not counted by the engine', 'none').split(', ').filter(Boolean),
      values: Object.fromEntries(TABLE_NUMBERS.map((id) => [id, numberIn(cell(id))])) as Record<
        TableNumber,
        number | null
      >
    }
  }
  const count = Math.min(fields.get('path')?.length ?? 1, 1 + MOST_OPTIONS)
  const [now, ...options] = Array.from({ length: count }, (_, at) => pathAt(at) ?? []).flat()
  return now ? { now, options } : null
}
