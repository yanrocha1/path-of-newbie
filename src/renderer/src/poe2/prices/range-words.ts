import { LEAST_SAID, shownAmount, type PriceCurrency } from '../../../../shared/poe2/prices'
import type { Guess } from '../../../../shared/poe2/trade'
import type { Poe2Texts } from '../i18n/texts'

/** The game's own words, the same in both languages. */
export const CURRENCY: Record<PriceCurrency, string> = {
  chaos: 'Chaos',
  exalted: 'Exalted',
  divine: 'Divine'
}

export const sayAmount = (amount: number, { n }: Poe2Texts): string => n(shownAmount(amount), 2)

export function sayRange(
  { low, high }: { readonly low: number; readonly high: number },
  unit: PriceCurrency,
  texts: Poe2Texts
): string {
  const { t } = texts
  const currency = CURRENCY[unit]
  const say = (amount: number): string => sayAmount(amount, texts)
  if (high < LEAST_SAID) {
    return t('worthUnder', { least: say(LEAST_SAID), currency })
  }
  if (low < LEAST_SAID) {
    return t('worthUpTo', { high: say(high), currency })
  }
  const said = { low: say(low), high: say(high), currency }
  return t(said.low === said.high ? 'worthOne' : 'worthRange', said)
}

/** Only worse ones came. */
export const sayFrom: typeof sayRange = ({ low }, unit, texts) =>
  low < LEAST_SAID
    ? sayRange({ low, high: low }, unit, texts)
    : texts.t('worthFrom', { low: sayAmount(low, texts), currency: CURRENCY[unit] })

/** Nobody took them at that price. */
export const sayUpTo: typeof sayRange = ({ high }, unit, texts) =>
  high < LEAST_SAID
    ? sayRange({ low: high, high }, unit, texts)
    : texts.t('worthUpTo', { high: sayAmount(high, texts), currency: CURRENCY[unit] })

/** With the end this many times the start, the range would only confuse. */
const TOO_WIDE = 4

/** Before the site says anything: about how much it may be, and why it is only that. */
export const sayGuess = (
  { low, middle, high, currency }: Guess,
  why: string,
  texts: Poe2Texts
): string =>
  low < LEAST_SAID
    ? why
    : texts.t(high > low * TOO_WIDE ? 'worthGuessWide' : 'worthGuess', {
        middle: sayAmount(middle, texts),
        low: sayAmount(low, texts),
        high: sayAmount(high, texts),
        currency: CURRENCY[currency],
        why
      })
