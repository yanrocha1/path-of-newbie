import type { NotCompared } from '../../../../shared/poe2/trade'
import type { Poe2Texts, TextKey } from '../i18n/texts'

const APART: Record<Exclude<NotCompared['is'], 'line' | 'skill'>, TextKey> = {
  fractured: 'apartFractured',
  corrupted: 'apartCorrupted',
  mirrored: 'apartMirrored',
  sanctified: 'apartSanctified',
  sockets: 'apartSockets'
}

/** What the item has and the others do not, or nobody could compare. Empty when there is nothing. */
export function sayLacks(
  lacks: readonly NotCompared[],
  { t, n }: Poe2Texts,
  /** So many by name, and the rest only counted. */
  most = 2
): string {
  const names = lacks.map((one) =>
    one.is === 'line' || one.is === 'skill' ? one.text : t(APART[one.is])
  )
  const first = names.slice(0, most).join(', ')
  const more = names.length - most
  return more > 0 ? t('alikeMore', { what: first, n: n(more) }) : first
}

/** Why nothing found says what the item is worth. */
export function sayUnsure(lacks: readonly NotCompared[], texts: Poe2Texts): string {
  const what = sayLacks(lacks, texts)
  return what ? texts.t('worthUnsure', { what }) : texts.t('worthUnsureSpread')
}
