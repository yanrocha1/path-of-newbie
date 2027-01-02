import type { TextKey } from '../i18n/texts'

export type Typed =
  | { readonly is: 'number'; readonly value: number }
  /** Left out: they do not know it. */
  | { readonly is: 'empty' }
  | { readonly is: 'wrong'; readonly why: TextKey }

const MOST_DIGITS = 6
/** One to three digits, and then only whole thousands: `1.234`, `1,234` or `1 234`. */
const THOUSANDS = /^-?\d{1,3}(?:[., \u00a0]\d{3})+$/

/** A number as the person reads it in the game. `hasCap`: of a resistance, `75% (90%)` is the 90. */
export function typedNumber(written: string, hasCap: boolean): Typed {
  const text = written.trim()
  if (text === '') {
    return { is: 'empty' }
  }
  const inside = hasCap ? /^-?\d+ ?%? ?\((.+)\)$/.exec(text)?.[1] : undefined
  const bare = (inside ?? text).replace(/ ?%$/, '').trim()
  const whole = THOUSANDS.test(bare) ? bare.replaceAll(/[^\d-]/g, '') : bare
  if (/^-?\d+$/.test(whole) && whole.replace('-', '').length <= MOST_DIGITS) {
    return { is: 'number', value: Number(whole) }
  }
  return { is: 'wrong', why: /^-?\d+[.,]\d+$/.test(bare) ? 'matchWholeOnly' : 'matchOnlyNumber' }
}
