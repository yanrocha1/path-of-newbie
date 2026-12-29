import type { CopiedWorth } from '../../../../shared/poe2/trade'
import type { Poe2Texts } from '../i18n/texts'
import { sayLacks } from './lacks-words'
import { CURRENCY, sayAmount } from './price-words'

type Range = Extract<CopiedWorth, { is: 'range' }>

const sayAlike = ({ alike }: Range, { t, n }: Poe2Texts): string | null =>
  alike ? t('alikeLines', { in: n(alike.in), of: n(alike.of) }) : null

/** The same over the game, where only one of them fits: "alike in 6 of 6" would say that nothing is missing
 *  beside a value that is only from there up. */
export function sayAlikeShort(worth: CopiedWorth, texts: Poe2Texts): string | null {
  if (worth.is !== 'range') {
    return null
  }
  const what = worth.atLeast ? sayLacks(worth.lacks ?? [], texts) : ''
  return what ? texts.t('overLacks', { what }) : sayAlike(worth, texts)
}

/** Where the value came from: how much of the item those it was read from have, what they do not, and what
 *  the ones most like it ask. Nothing of what an older version kept. */
export function sayLikeness(worth: CopiedWorth, texts: Poe2Texts): readonly string[] {
  if (worth.is !== 'range') {
    return []
  }
  const { t } = texts
  const alike = sayAlike(worth, texts)
  const { lacks = [], closest, currency } = worth
  const has = sayLacks(lacks, texts)
  const said = [...(alike ? [alike] : []), ...(has ? [t('alikeLacks', { what: has })] : [])].join(
    ' · '
  )
  return [
    ...(said ? [said] : []),
    ...(closest
      ? [
          t('alikeClosest', {
            low: sayAmount(closest.low, texts),
            high: `${sayAmount(closest.high, texts)} ${CURRENCY[currency]}`
          })
        ]
      : [])
  ]
}
