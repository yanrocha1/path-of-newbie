import type { CopiedWorth } from '../../../../shared/poe2/trade'
import type { Poe2Texts } from '../i18n/texts'
import { sayLacks } from './lacks-words'
import { CURRENCY, sayAmount } from './price-words'

type Range = Extract<CopiedWorth, { is: 'range' }>

const sayAlike = ({ alike }: Range, { t, n }: Poe2Texts): string | null =>
  alike ? t('alikeLines', { in: n(alike.in), of: n(alike.of) }) : null

/** What the ones most like it ask. */
function sayClosest({ closest, currency }: Range, texts: Poe2Texts): string | null {
  return closest
    ? texts.t('alikeClosest', {
        low: sayAmount(closest.low, texts),
        high: `${sayAmount(closest.high, texts)} ${CURRENCY[closest.currency ?? currency]}`
      })
    : null
}

/** The same over the game, in one line that is cut at its end: "alike in 6 of 6" would say that nothing is missing
 *  beside a value that is only from there up. */
export function sayAlikeShort(worth: CopiedWorth, texts: Poe2Texts): string | null {
  if (worth.is !== 'range') {
    return null
  }
  const what = worth.atLeast ? sayLacks(worth.lacks ?? [], texts) : ''
  const asked = worth.atLeast ? sayClosest(worth, texts) : null
  const lacks = what ? texts.t('overLacks', { what }) : null
  return [asked, lacks].filter(Boolean).join(' · ') || sayAlike(worth, texts)
}

/** Where the value came from: how much of the item those it was read from have, what they do not, and what
 *  the ones most like it ask. Nothing of what an older version kept. */
export function sayLikeness(worth: CopiedWorth, texts: Poe2Texts): readonly string[] {
  if (worth.is !== 'range') {
    return []
  }
  const { t } = texts
  const alike = sayAlike(worth, texts)
  const { lacks = [] } = worth
  const asked = sayClosest(worth, texts)
  const has = sayLacks(lacks, texts)
  const said = [...(alike ? [alike] : []), ...(has ? [t('alikeLacks', { what: has })] : [])].join(
    ' · '
  )
  return [...(said ? [said] : []), ...(asked ? [asked] : [])]
}
