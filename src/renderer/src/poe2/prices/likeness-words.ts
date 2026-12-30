import type { CopiedWorth } from '../../../../shared/poe2/trade'
import type { Poe2Texts } from '../i18n/texts'
import { sayLacks } from './lacks-words'
import { CURRENCY, sayAmount } from './price-words'

type Range = Extract<CopiedWorth, { is: 'range' }>

const sayAlike = ({ alike }: Range, { t, n }: Poe2Texts): string | null =>
  alike ? t('alikeLines', { in: n(alike.in), of: n(alike.of) }) : null

/** What the ones most like it ask. */
function sayClosest({ closest, currency }: Range, texts: Poe2Texts): string | null {
  if (!closest) {
    return null
  }
  const [low, most] = [sayAmount(closest.low, texts), sayAmount(closest.high, texts)]
  const high = `${most} ${CURRENCY[closest.currency ?? currency]}`
  return low === most
    ? texts.t('alikeClosestOne', { high })
    : texts.t('alikeClosest', { low, high })
}

/** The same over the game, in two short lines: "alike in 6 of 6" would say that nothing is missing beside a
 *  value that is only from there up. */
export function sayAlikeShort(worth: CopiedWorth, texts: Poe2Texts): readonly string[] {
  if (worth.is !== 'range') {
    return []
  }
  const asked = worth.atLeast ? sayClosest(worth, texts) : null
  const lacks = worth.atLeast ? (worth.lacks ?? []) : []
  // How many goes first: a long name is cut at its end.
  const named = lacks.slice(0, asked ? 1 : 2)
  const what = sayLacks(named, texts)
  const isMore = lacks.length > named.length
  const said = [
    asked,
    what
      ? texts.t(isMore ? 'overLacksMany' : 'overLacks', { what, n: texts.n(lacks.length) })
      : null
  ]
  const lines = said.filter((line) => line !== null)
  return lines.length > 0 ? lines : [sayAlike(worth, texts)].filter((line) => line !== null)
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
