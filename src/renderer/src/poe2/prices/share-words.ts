import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { defenceShare, type DefenceShare } from '../../../../shared/poe2/trade'
import { linesOfItem } from '../../../../shared/poe2/trade/copied-lines'
import type { Poe2Texts, TextKey } from '../i18n/texts'

const PIECE = {
  body: ['shareBody', 'shareBodySpirit'],
  helmet: ['shareHelmet', 'shareHelmet'],
  gloves: ['shareGloves', 'shareGloves'],
  boots: ['shareBoots', 'shareBootsSpeed']
} as const satisfies Record<DefenceShare['kind'], readonly [free: TextKey, taken: TextKey]>
const MOST: Readonly<Record<string, TextKey>> = {
  ar: 'mostAr',
  ev: 'mostEv',
  es: 'mostEs',
  'ar ev': 'mostArEv',
  'ar es': 'mostArEs',
  'ev es': 'mostEvEs',
  'ar ev es': 'mostArEvEs'
}

const SHORT = { ar: 'shareShortAr', ev: 'shareShortEv', es: 'shareShortEs' } as const

/** Where the total is not the whole of it. */
function besidesOf({ kind, of }: DefenceShare): TextKey | null {
  const [hasArmour, hasEvasion] = [of.includes('ar'), of.includes('ev')]
  if (!hasArmour && !hasEvasion) {
    return null
  }
  if (kind !== 'body') {
    return 'notEnoughLife'
  }
  return hasArmour && hasEvasion
    ? 'notEnoughBoth'
    : hasArmour
      ? 'notEnoughArmour'
      : 'notEnoughEvasion'
}

export type ShareWords = {
  readonly line: string
  /** What the number does not say. */
  readonly beside: string | null
  readonly full: string
  /** The same, and how it is counted. */
  readonly tip: string
  /** Only the number, beside the name of the base. */
  readonly short: string
}

/** How near a copied piece is to the most defence its type can have. It comes from the text alone, so it is
 *  there from the start and nothing on the card moves for it. */
export function sayShare(
  { text }: Pick<CopiedItemCard, 'text'>,
  { t, n }: Poe2Texts
): ShareWords | null {
  const item = linesOfItem(text)
  const share = item && defenceShare(item)
  if (!share) {
    return null
  }
  const percent = n(share.percent)
  const line = t(PIECE[share.kind][share.isTaken ? 1 : 0], {
    n: percent,
    most: t(MOST[share.of.join(' ')]!)
  })
  const besides = besidesOf(share)
  const beside =
    [share.percent > 100 ? t('shareOver') : null, besides && t(besides)]
      .filter(Boolean)
      .join(' ') || null
  const full = [line, beside].filter(Boolean).join(' ')
  return {
    line,
    beside,
    full,
    tip: `${full} ${t('shareQuality')}`,
    short: t(share.of.length === 1 ? SHORT[share.of[0]!] : 'shareShortMixed', { n: percent })
  }
}
