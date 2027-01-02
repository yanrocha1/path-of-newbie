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

/** What ties a number to the words after it: "38% to Fire Resistance", "38% à Resistência a Fogo". */
const LINK = /^(?:para [ao]|to|of|de|do|da|dos|das|a|à|às|ao|aos|para) /
/** Without its number, a time or a distance says nothing. */
const UNIT = /^(?:seconds?|metres?|segundos?|metros?|s|m|times|vezes)(?![\p{L}])/u
/** What has an object of its own, with or without how much of it. */
const VERB =
  /(?:^|[ \n])(?:gains?|grants?|have|has|deals?|recovers?|regenerates?|leech(?:es)?|loses?|converts?|adds?|restores?|takes?|prevents?|breaks?|generates?|removes?|sacrifices?|penetrates?|appl(?:y|ies)|inflicts?|spawns?|contains?|provides?|fires?|adiciona|ganham?|têm|tem|recuperam?|regeneram?|perdem?|causam?|concedem?|convertem?|restauram?|sofrem?|evita|quebram?|geram?|removem?|sacrificam?|ignoram?|aplicam?|infligem?|contêm|contém|disparam?|recebem?|refletem?)$/iu
const CHANGED = /(?:aumentad|reduzid)[oa]s? em$/i
const FASTER = /^(?:faster|slower|mais rápid[oa]|mais devagar)(?![\p{L}])/u

/** The two sides of a number as one name, or null where the words need it. */
function joined(before: string, after: string): string | null {
  if (UNIT.test(after)) {
    return null
  }
  const rest = after.replace(LINK, '')
  if (before === '' || before.endsWith(':')) {
    return `${before} ${rest}`.trim()
  }
  if (CHANGED.test(before)) {
    return `${before.slice(0, -' em'.length)} ${after}`.trim()
  }
  return (VERB.test(before) && rest !== '') ||
    FASTER.test(after) ||
    (/(?:^| )a$/i.test(before) && after.startsWith('chance'))
    ? `${before} ${rest}`
    : null
}

/** What is left of a line once the number that is asked for is out of it. Null when another number says
 *  what the line is, or the words need this one, and it has to stay whole. `value`: null of a sum. */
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
  const left = joined(before.trim(), after.replace(/^%/, '').trim())
    ?.replaceAll(/ {2,}/g, ' ')
    .replaceAll(/ (?=[,.])/g, '')
  return left ? left[0]!.toUpperCase() + left.slice(1) : null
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
  // Whole, the line already says it.
  const isSaid =
    name === whole &&
    says.length === 1 &&
    (says[0]!.match(EACH) ?? []).some((one) => isOf([one], value))
  const percent = !number && says.every((one) => /\d%/.test(one)) ? '%' : ''
  return {
    name,
    own:
      ends?.length === 2
        ? t('adjustOwnMiddle', { value: n(value, 2), low: ends[0]!, high: ends[1]! })
        : isSaid
          ? null
          : `${n(value, 2)}${percent}`
  }
}
