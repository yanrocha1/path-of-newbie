import type { Poe2Texts } from '../i18n/texts'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** How long ago, in the fewest words. The clock of the PC may have been changed: a time still to come
 *  has no age, and none is made up. */
export function sayAge(at: number, { t, l }: Poe2Texts, now = Date.now()): string {
  const age = now - at
  if (age < -MINUTE) {
    return t('valueNoDate')
  }
  if (age < MINUTE) {
    return t('valueNow')
  }
  const words = new Intl.RelativeTimeFormat(l({ pt: 'pt-BR', en: 'en-US' }), { style: 'short' })
  return age < HOUR
    ? words.format(-Math.floor(age / MINUTE), 'minute')
    : age < DAY
      ? words.format(-Math.floor(age / HOUR), 'hour')
      : words.format(-Math.floor(age / DAY), 'day')
}
