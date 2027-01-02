import type { AdjustLine } from '../../../../shared/poe2/trade'
import type { Poe2Texts } from '../i18n/texts'
import { nameOfLine } from './adjust-words'

const NUMBER = String.raw`[+-]?\d+(?:[.,]\d+)*`
/** "20 to 34", "20 a 34" and "de 20 a 34". */
const RANGE = new RegExp(
  String.raw`(?:\bde )?(${NUMBER})(?: to | a | até |[-\u2013])(${NUMBER})`,
  'i'
)
const ONE = new RegExp(NUMBER)
const EACH = new RegExp(NUMBER, 'g')
const SAME = 0.011

/** Both ways it may be meant: "1,200" and "3,2". */
const readings = (said: string): readonly number[] => [
  Number(said.replace(',', '.')),
  Number(said.replaceAll(/[.,]/g, ''))
]
const isOf = (said: readonly string[], value: number): boolean => {
  const [one = [], other] = said.map(readings)
  return (other ? one.map((low, at) => (low + other[at]!) / 2) : one).some(
    (middle) => Math.abs(Math.abs(middle) - Math.abs(value)) < SAME
  )
}

/** What is left of a line once the number that is asked for is out of it. Null when another number says
 *  what the line is, and it has to stay whole. `value`: null of a sum. */
function without(line: string, value: number | null): string | null {
  const found = RANGE.exec(line) ?? ONE.exec(line)
  if (!found) {
    return null
  }
  const before = line.slice(0, found.index)
  const after = line.slice(found.index + found[0].length)
  const said = found.length > 1 ? found.slice(1) : [found[0]]
  if (/\d/.test(before + after) || (value !== null && !isOf(said, value))) {
    return null
  }
  const left = `${before}${after.replace(/^ de /, ' ')}`.replaceAll(/ {2,}/g, ' ').trim()
  return left === '' ? null : left
}

/** The name of a line beside the two fields of its number, and the number of the person's own item. */
export function lineBesideNumber(
  line: AdjustLine,
  texts: Poe2Texts
): { readonly name: string; readonly own: string | null } {
  const { t, n } = texts
  const { value, says, number, isMiddle } = line
  const whole = nameOfLine(line, texts)
  if (value === null || line.cannot) {
    return { name: whole, own: null }
  }
  const left = number ? [] : says.map((one) => without(one, says.length === 1 ? value : null))
  const name = left.length > 0 && left.every(Boolean) ? [...new Set(left)].join(' + ') : whole
  const ends = isMiddle && says.length === 1 ? says[0]!.match(EACH) : null
  const percent = !number && says.every((one) => /\d%/.test(one)) ? '%' : ''
  return {
    name,
    own:
      ends?.length === 2
        ? t('adjustOwnMiddle', { value: n(value, 2), low: ends[0]!, high: ends[1]! })
        : t('adjustOwn', { value: `${n(value, 2)}${percent}` })
  }
}
