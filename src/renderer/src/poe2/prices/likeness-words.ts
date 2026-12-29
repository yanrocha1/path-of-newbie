import type { CopiedWorth, NotCompared } from '../../../../shared/poe2/trade'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import { CURRENCY, sayAmount } from './price-words'

const APART: Record<Exclude<NotCompared['is'], 'line' | 'skill'>, TextKey> = {
  fractured: 'apartFractured',
  corrupted: 'apartCorrupted',
  mirrored: 'apartMirrored',
  sanctified: 'apartSanctified',
  sockets: 'apartSockets'
}
const MOST_LACKS_SAID = 2

/** Where the value came from: how much of the item those it was read from have, what they do not, and what
 *  the ones most like it ask. Nothing of what an older version kept. */
export function sayLikeness(worth: CopiedWorth, texts: Poe2Texts): readonly string[] {
  if (worth.is !== 'range') {
    return []
  }
  const { t, n } = texts
  const { alike, lacks = [], closest, currency } = worth
  const names = lacks.map((one) =>
    one.is === 'line' || one.is === 'skill' ? one.text : t(APART[one.is])
  )
  const first = names.slice(0, MOST_LACKS_SAID).join(', ')
  const more = names.length - MOST_LACKS_SAID
  const has = more > 0 ? t('alikeMore', { what: first, n: n(more) }) : first
  const said = [
    ...(alike ? [t('alikeLines', { in: n(alike.in), of: n(alike.of) })] : []),
    ...(has ? [t('alikeLacks', { what: has })] : [])
  ].join(' · ')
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
